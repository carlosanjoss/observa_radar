"""Read-only technical sample; does not create scientific results or analyses."""
import json,time,resource,tempfile,os
from sqlalchemy import select
from app.db.session import SessionLocal
from app.models.entities import DatasetRegistry
from app.datasets.adapter import DatasetAdapter
from app.analyses.disk_corpus import spool,DiskCorpus
from app.analyses.lexical import run

if __name__=='__main__':
    started=time.perf_counter()
    with SessionLocal() as db,tempfile.TemporaryDirectory(prefix='radar-benchmark-') as folder:
        dataset=db.scalar(select(DatasetRegistry).where(DatasetRegistry.source_table=='analise_bert_fonte',DatasetRegistry.is_active==True))
        adapter=DatasetAdapter(dataset);path=os.path.join(folder,'corpus.sqlite')
        count=spool(path,(r for batch in adapter.batches({},100000,2000) for r in batch),lambda *_:None)
        read_seconds=time.perf_counter()-started;corpus=DiskCorpus(path);begun=time.perf_counter()
        try:result=run(corpus,{'min_frequency':2,'max_terms':100,'window':5})
        finally:corpus.close()
        print(json.dumps({'technical_benchmark':True,'source':'analise_bert_fonte','source_writes':False,'sample_documents':count,'source_and_disk_seconds':round(read_seconds,3),'lexical_seconds':round(time.perf_counter()-begun,3),'peak_rss_mib':round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024,1),'temporary_corpus_bytes':os.path.getsize(path),'terms_returned':len(result['terms']),'scope':'Primeiros 100 mil registros segundo ordenação do adaptador. Não é benchmark de BERTopic ou captura de snapshot; não representa validação científica.'},ensure_ascii=False))
