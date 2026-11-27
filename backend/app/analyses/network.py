"""Exact edge aggregation on disk; only the final graph is materialized."""
from collections import Counter
import sqlite3,json

def run(records,p,progress=None):
    report=progress or (lambda *_:None);db=sqlite3.connect('')
    try:
        db.executescript('CREATE TABLE docs(id TEXT PRIMARY KEY); CREATE TABLE parents(id TEXT); CREATE TABLE actors(id TEXT PRIMARY KEY,payload TEXT); CREATE TABLE edges(source TEXT,target TEXT,kind TEXT,weight INTEGER,PRIMARY KEY(source,target,kind));')
        exclusions=Counter();types=Counter();has_metadata=False
        for i,r in enumerate(records,1):
            has_metadata|='network_exclusion' in r
            if 'id' in r:db.execute('INSERT OR IGNORE INTO docs VALUES(?)',(str(r['id']),))
            source=r.get('source_id');target=r.get('target_id')
            if target is not None and r.get('target_document_id'):db.execute('INSERT INTO parents VALUES(?)',(str(r['target_document_id']),))
            if source is None or target is None:exclusions[r.get('network_exclusion') or 'missing_edge']+=1
            else:
                kind=r.get('interaction_type','observed');types[kind]+=1
                db.execute('INSERT INTO edges VALUES(?,?,?,1) ON CONFLICT(source,target,kind) DO UPDATE SET weight=weight+1',(str(source),str(target),kind))
                for key,actor in [(str(source),r.get('source_actor')),(str(target),r.get('target_actor'))]:
                    if actor:
                        db.execute('INSERT INTO actors VALUES(?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload',(key,json.dumps(actor,ensure_ascii=False)))
                    else:
                        db.execute('INSERT OR IGNORE INTO actors VALUES(?,?)',(key,json.dumps({'id':key})))
            if i%1000==0:
                db.commit();report('Agregando interações',65,{'processed_documents':i,'total_documents':len(records),'phase':'network'})
        db.commit()
        if not types and not has_metadata:raise ValueError('Este dataset não possui metadados suficientes para análise de rede.')
        db.execute('CREATE TEMP TABLE grouped AS SELECT source,target,sum(weight) weight FROM edges GROUP BY source,target')
        db.execute('CREATE INDEX source_idx ON grouped(source)');db.execute('CREATE INDEX target_idx ON grouped(target)')
        nodes=[]
        for identity,payload in db.execute('SELECT id,payload FROM actors'):
            incoming,iw=db.execute('SELECT count(*),coalesce(sum(weight),0) FROM grouped WHERE target=?',(identity,)).fetchone()
            outgoing,ow=db.execute('SELECT count(*),coalesce(sum(weight),0) FROM grouped WHERE source=?',(identity,)).fetchone()
            nodes.append({**json.loads(payload),'id':identity,'in_degree':incoming,'out_degree':outgoing,'weighted_degree':iw+ow})
        nodes.sort(key=lambda n:(-n['weighted_degree'],n['id']))
        edge_types={}
        for a,b,kind,weight in db.execute('SELECT source,target,kind,weight FROM edges'):edge_types.setdefault((a,b),{})[kind]=weight
        edges=[{'source':a,'target':b,'weight':w,'types':edge_types[(a,b)]} for a,b,w in db.execute('SELECT source,target,weight FROM grouped ORDER BY weight DESC,source,target')]
        labels={}
        for n in nodes:labels.setdefault((n.get('platform',''),str(n.get('label','')).casefold()),[]).append(n['id'])
        basis=dict(Counter(n.get('identity_basis','mapped') for n in nodes))
        audit={'native_id_nodes':basis.get('author_id',0),'fallback_nodes':len(nodes)-basis.get('author_id',0),'total_nodes':len(nodes),'shared_labels':[{'platform':platform,'label':label,'actor_ids':ids} for (platform,label),ids in labels.items() if label and len(ids)>1],'note':'Nomes iguais com IDs distintos permanecem separados; identidades por nome exigem validação humana.'}
        outside=db.execute('SELECT count(*) FROM parents p WHERE NOT EXISTS(SELECT 1 FROM docs d WHERE d.id=p.id)').fetchone()[0]
        return {'nodes':nodes,'edges':edges,'directed':True,'interaction_count':sum(types.values()),'interaction_types':dict(types),'identity_audit':audit,'coverage':{'selected_documents':len(records),'documents_with_interaction':sum(types.values()),'excluded_documents':sum(exclusions.values()),'exclusions':dict(exclusions),'interactions_with_parent_outside_corpus':outside,'actor_identity_basis':basis},'notes':['Arestas dirigidas: autor do documento selecionado → autor do registro-pai; somente vínculos armazenados.','Filtros aplicam-se às origens; o pai pode estar fora do recorte.','IDs nativos são preferidos e plataformas são separadas. Nomes podem conter homônimos.','Agregação exata em disco; o grafo final ainda exige memória proporcional a nós e arestas.']}
    finally:db.close()
