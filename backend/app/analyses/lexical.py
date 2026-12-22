from collections import Counter
from math import log2
import sqlite3
from .text import tokens,DEFAULT_STOPWORDS

def tokenizer(p, forms=None):
    from .matching import form_normalizer
    normalize = form_normalizer(p.get('normalization', 'none'))
    stops = {normalize(w.lower()) for w in p.get('stopwords', DEFAULT_STOPWORDS)}
    def prepare(text):
        result = []
        for token in tokens(text, ()):
            term = normalize(token)
            if term not in stops:
                result.append(term)
                if forms is not None and term in forms:
                    forms[term][token] += 1
        return result
    return prepare


def run(records,p,progress=None):
    maximum=int(p.get('max_terms',100));minimum=int(p.get('min_frequency',2));window=int(p.get('window',5))
    if not 1<=maximum<=1000 or minimum<1 or not 1<=window<=50:raise ValueError('Limites lexicais inválidos.')
    words=p.get('stopwords',DEFAULT_STOPWORDS)
    if not isinstance(words,list) or any(not isinstance(w,str) for w in words):raise ValueError('Stopwords devem ser uma lista de palavras.')
    prepare=tokenizer(p);report=progress or (lambda *_:None)
    db=sqlite3.connect('')
    try:
        db.execute('CREATE TABLE terms(token TEXT PRIMARY KEY,frequency INTEGER NOT NULL)')
        counts=Counter()
        def flush():
            db.executemany('INSERT INTO terms VALUES(?,?) ON CONFLICT(token) DO UPDATE SET frequency=frequency+excluded.frequency',counts.items());db.commit();counts.clear()
        valid = 0
        for i,r in enumerate(records,1):
            prepared = prepare(r.get('text'))
            valid += bool(prepared)
            counts.update(prepared)
            if i%500==0:
                flush();report('Contando termos',55,{'processed_documents':i,'total_documents':len(records),'phase':'lexical_frequency'})
        flush()
        selected=dict(db.execute('SELECT token,frequency FROM terms WHERE frequency>=? ORDER BY frequency DESC,rowid LIMIT ?',(minimum,maximum)))
        total=db.execute('SELECT coalesce(sum(frequency),0) FROM terms').fetchone()[0]
        forms = {t: Counter() for t in selected} if p.get('normalization') in ('lemma','stem') else {}
        prepare = tokenizer(p, forms or None)
        edges=Counter()
        for number,r in enumerate(records,1):
            doc=prepare(r.get('text'))
            for i,a in enumerate(doc):
                if a not in selected:continue
                for b in doc[i+1:i+window+1]:
                    if b in selected and a!=b:edges[tuple(sorted((a,b)))]+=1
            if number%500==0:report('Calculando coocorrências',75,{'processed_documents':number,'total_documents':len(records),'phase':'lexical_edges'})
        pair_total=sum(edges.values())
        marginal=Counter()
        for (a,b),count in edges.items():
            marginal[a]+=count;marginal[b]+=count
        ranked=edges.most_common()
        strongest={term:set() for term in selected}
        for (a,b),_ in ranked:
            if len(strongest[a]) < 5: strongest[a].add(b)
            if len(strongest[b]) < 5: strongest[b].add(a)
        visible=[(a,b,count) for (a,b),count in ranked if count>=2 and (b in strongest[a] or a in strongest[b])]
        return {'terms':[{'term':t,'frequency':c, **({'forms':dict(forms[t].most_common())} if t in forms else {})} for t,c in selected.items()],'nodes':[{'id':t,'weight':c} for t,c in selected.items()],'edges':[{'source':a,'target':b,'weight':count} for (a,b),count in ranked],'display_edges':[{'source':a,'target':b,'weight':count,'pmi':round(log2(2*count*pair_total/(marginal[a]*marginal[b])),4) if pair_total else None} for a,b,count in visible],'token_count':total,'eligible_documents':valid,'excluded_documents':len(records)-valid,'window':window,'cooccurrence_definition':'Pares de ocorrências em uma janela de tokens posteriores dentro de cada documento, após stopwords. Rede: vínculos com pelo menos duas ocorrências entre os cinco mais fortes de cada termo (união). PMI simétrico em bits (v2): cada par não dirigido equivale a duas orientações equiprováveis; marginais das extremidades nos pares selecionados.','processing':'Contagem exata em disco e duas passagens; sem amostragem.','edge_display':{'minimum_frequency':2,'top_neighbors_per_term':5,'association_metrics':['frequency','pmi']}}
    finally:db.close()
