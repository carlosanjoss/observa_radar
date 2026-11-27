"""Technical fixtures only: reports performance, never scientific findings."""
import json,time,resource
from app.analyses.streaming import describe
from app.core.config import settings

def benchmark(total):
    def batches():
        for start in range(0,total,2000):
            yield [{'id':str(i),'text':'Fixture sintética de desempenho. '*10,'platform':'fixture','layer2':['a','b'],'created_at':'2026-01-01'} for i in range(start,min(start+2000,total))]
    start=time.perf_counter();result=describe(batches(),{},lambda *_:None)
    assert result['total']==total and result['counts']['layer2']['a']==total
    return {'documents':total,'seconds':round(time.perf_counter()-start,3),'peak_rss_kib':resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,'scope':'Agregação de fixture sintética; não mede leitura PostgreSQL nem captura do corpus.'}

if __name__=='__main__':
    import sys
    if '--bertopic' in sys.argv:
        from app.analyses.engine import run_analysis
        sentences=['A pesquisa de astronomia observa planetas estrelas galáxias e telescópios.','O cultivo agrícola depende da chuva solo sementes e colheita.','A música reúne instrumentos melodias ritmos e apresentações culturais.']
        records=[{'id':str(i),'text':sentences[i%3]*8+f' Documento técnico de teste {i}.'} for i in range(36)]
        start=time.perf_counter()
        result=run_analysis(records,'bertopic',{'embedding_model':settings.bertopic_embedding_model,'embedding_revision':settings.bertopic_embedding_revision,'min_topic_size':3,'seed':42,'long_text_strategy':'chunk_mean'},{'fixture':True})
        assert len(result['assignments'])==len(records)
        print(json.dumps({'fixture_only':True,'documents':len(records),'seconds':round(time.perf_counter()-start,2),'model':result['model'],'assignment_count':len(result['assignments'])},ensure_ascii=False))
    else:print(json.dumps({'fixture_only':True,'benchmarks':[benchmark(100000),benchmark(1000000)]}))
