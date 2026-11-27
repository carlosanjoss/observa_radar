"""Create user-requested, retained technical analyses through the API; source is read-only."""
import json,secrets,time,logging
from collections import Counter
from datetime import timedelta
from pathlib import Path
from sqlalchemy import select,delete
from fastapi.testclient import TestClient
from app.main import app
from app.db.session import SessionLocal
from app.models.entities import User,UserSession,DatasetRegistry,AuditLog,now
from app.auth.security import token_hash
from app.datasets.adapter import DatasetAdapter

MANIFEST=Path('/tmp/radar-evaluation-suite.json')

def main():
    logging.getLogger('httpx').setLevel(logging.WARNING)
    logging.getLogger('radar.requests').setLevel(logging.WARNING)
    token=secrets.token_urlsafe(48)
    with SessionLocal() as db:
        user=db.scalar(select(User).where(User.email=='admin@admin.com.br',User.is_active==True))
        assert user is not None and user.role=='ADMIN'
        dataset=db.scalar(select(DatasetRegistry).where(DatasetRegistry.source_table=='analise_bert_fonte',DatasetRegistry.is_active==True))
        adapter=DatasetAdapter(dataset);dataset_id=dataset.id
        with adapter.engine.connect() as connection:
            platforms=list(connection.scalars(select(adapter.columns['platform']).distinct().where(adapter.columns['platform'].is_not(None)).limit(4)))
        records=[]
        for platform in sorted(platforms):
            records.extend(adapter.records({'platform':platform},limit=250,fields=['id','platform','text','layer2']))
        ids=[r['id'] for r in records]
        categories=Counter(c for r in records for c in (r.get('layer2') or []))
        top=[c for c,_ in categories.most_common(2)]
        text_ids=[r['id'] for r in records if len(str(r.get('text') or '').split())>=8][:200]
        assert len(text_ids)>=30,'Not enough text records for technical suite'
        db.add(UserSession(token_hash=token_hash(token),user_id=user.id,expires_at=now()+timedelta(hours=2)))
        db.add(AuditLog(user_id=user.id,action='USER_REQUESTED_EVALUATION_SUITE',details={'sample_documents':len(ids),'source_writes':False}));db.commit()
    report={'created_at':now().isoformat(),'technical_only':True,'source_read_only':True,'sample_documents':len(ids),'runs':[],'checks':[]}
    def save():MANIFEST.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
    try:
        with TestClient(app) as web:
            web.cookies.set('radar_session',token)
            def request(method,path,**kw):
                response=web.request(method,'/api'+path,**kw)
                if response.status_code>=300:raise RuntimeError(f'{method} {path}: HTTP {response.status_code}')
                return response.json()
            project=request('POST','/projects',json={'name':'Avaliações técnicas — 19/10/2026','description':'Execuções solicitadas para testar a plataforma. Recortes técnicos limitados; não são resultados científicos validados. Inclui comparação de parâmetros, multirrótulos, rede e reprodução.','tags':['teste','avaliação técnica']})
            report['project_id']=project['id'];save()
            cases=[('Descritiva mensal — todas as plataformas','descriptive',{'id':ids},{'period':'month','cross_dimensions':['platform','layer2']}),('Descritiva diária — classificação','descriptive',{'id':ids},{'period':'day','cross_dimensions':['platform','layer1']})]
            if top:cases.append(('Camada 2 — um tipo','descriptive',{'id':ids,'layer2':top[:1]},{}))
            if len(top)>1:cases.append(('Camada 2 — dois tipos (união)','descriptive',{'id':ids,'layer2':top},{}))
            for platform in sorted(platforms)[:2]:
                cases.append((f'Rede — {platform}','network',{'id':ids,'platform':platform},{}))
            cases.extend([
                ('Lexical — janela 3','lexical',{'id':text_ids},{'window':3,'max_terms':50,'min_frequency':2}),
                ('Lexical — janela 8','lexical',{'id':text_ids},{'window':8,'max_terms':100,'min_frequency':2}),
                ('LDA — 3 tópicos','lda',{'id':text_ids},{'n_topics':3,'max_iter':10,'seed':42}),
                ('LDA — 6 tópicos','lda',{'id':text_ids},{'n_topics':6,'max_iter':10,'seed':42}),
                ('BERTopic — textos completos em trechos','bertopic',{'id':text_ids[:100]},{'min_topic_size':5,'seed':42,'long_text_strategy':'chunk_mean'}),
                ('BERTopic — início do texto (comparação)','bertopic',{'id':text_ids[:100]},{'min_topic_size':5,'seed':42,'long_text_strategy':'truncate'}),
                ('Wordscores — referências técnicas arbitrárias','wordscores',{'id':text_ids[:80]},{'references':{str(text_ids[0]):-1,str(text_ids[79]):1}}),
                ('Wordfish — orientação técnica arbitrária','wordfish',{'id':text_ids[:80]},{'direction':[str(text_ids[0]),str(text_ids[79])]})])
            for title,method,filters,parameters in cases:
                run=request('POST','/analyses',json={'name':'[TESTE] '+title,'dataset_id':dataset_id,'analysis_type':method,'filters':filters,'parameters':parameters})
                report['runs'].append({'id':run['id'],'name':run['name'],'method':method,'documents':run['document_count'],'status':run['status']});save()
                request('PUT',f'/projects/{project["id"]}/analyses/{run["id"]}')
                request('POST',f'/analyses/{run["id"]}/annotations',json={'chart_id':'general','text':'Avaliação técnica solicitada pelo usuário. Recorte limitado para teste funcional; não representa o universo da base nem validação científica. Nos escalonamentos, referências e direção são arbitrárias para testar o mecanismo e não têm significado ideológico.','tags':['teste','não validado cientificamente']})
                print(json.dumps({'created':run['name'],'documents':run['document_count']},ensure_ascii=False),flush=True)
            def finish():
                deadline=time.monotonic()+3600;last=None
                while time.monotonic()<deadline:
                    pending=[]
                    for entry in report['runs']:
                        if entry['status'] in ('completed','failed','cancelled'):continue
                        state=request('GET','/analyses/'+entry['id']);entry.update(status=state['status'],seconds=state.get('duration'),error=state.get('error'))
                        if state['status'] in ('queued','running'):pending.append(entry)
                    save();counts=dict(Counter(r['status'] for r in report['runs']))
                    if counts!=last:print(json.dumps({'progress':counts}),flush=True);last=counts
                    if not pending:return
                    time.sleep(3)
                raise TimeoutError('Suite still running; manifest preserved')
            finish()
            original=report['runs'][0]
            if original['status']=='completed':
                clone=request('POST','/analyses/'+original['id']+'/reproduce')
                report['runs'].append({'id':clone['id'],'name':clone['name'],'method':'descriptive','documents':clone['document_count'],'status':clone['status']});save()
                request('PUT',f'/projects/{project["id"]}/analyses/{clone["id"]}');finish()
                a=request('GET','/analyses/'+original['id']+'/results');b=request('GET','/analyses/'+clone['id']+'/results')
                report['checks'].append({'check':'snapshot_replay','passed':a['snapshot']['sha256']==b['snapshot']['sha256'] and a['counts']==b['counts']})
            for entry in report['runs']:
                if entry['status']!='completed':continue
                result=request('GET','/analyses/'+entry['id']+'/results')
                docs=request('GET','/analyses/'+entry['id']+'/documents?page_size=2')
                export=request('GET','/analyses/'+entry['id']+'/export?format=json')
                report['checks'].append({'analysis_id':entry['id'],'check':'snapshot_documents_and_json','passed':docs['total']==entry['documents'] and docs['source']=='snapshot' and bool(export.get('result'))})
                if result.get('topics'):
                    topic=result['topics'][0]['id'];detail=request('GET',f'/analyses/{entry["id"]}/topics/{topic}/documents?page_size=2')
                    report['checks'].append({'analysis_id':entry['id'],'check':'topic_documents','passed':detail['total']==result['topics'][0]['count']})
            save();print(json.dumps({'finished':True,'project_id':project['id'],'statuses':dict(Counter(r['status'] for r in report['runs'])),'checks_passed':sum(c['passed'] for c in report['checks']),'checks_total':len(report['checks'])}),flush=True)
    finally:
        save()
        with SessionLocal() as db:
            db.execute(delete(UserSession).where(UserSession.token_hash==token_hash(token)));db.commit()

if __name__=='__main__':main()
