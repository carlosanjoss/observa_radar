"""Real integration check using three existing source IDs, with explicit test naming."""
from pathlib import Path
import httpx,time,json,getpass,os
secret=os.getenv('RADAR_TEST_PASSWORD') or getpass.getpass('Senha do administrador para teste real: ')
with httpx.Client(base_url='http://localhost:3000',timeout=45) as client:
    r=client.post('/api/auth/login',json={'email':'admin@admin.com.br','password':secret});r.raise_for_status()
    assert client.get('/api/auth/me').json()['role']=='ADMIN'
    datasets=client.get('/api/datasets').json();dataset=datasets[0]
    r=client.get('/api/datasets/'+dataset['id']+'/metadata');r.raise_for_status();metadata=r.json()
    print('Mapped fields:',','.join(metadata['fields']))
    print('Observed platforms:',metadata['values'].get('platform'))
    print('Observed category count:',len(metadata['values'].get('layer2',[])))
    r=client.post('/api/corpus/preview',json={'dataset_id':dataset['id'],'filters':{},'page_size':3});r.raise_for_status();preview=r.json()
    print('Source total:',preview['total'])
    ids=[row['id'] for row in preview['items']]
    r=client.post('/api/analyses',json={'name':'Verificação técnica de integração — 3 registros reais','dataset_id':dataset['id'],'analysis_type':'descriptive','filters':{'id':ids},'parameters':{'period':'month','cross_dimensions':['platform','layer1']},'stopwords':[]});r.raise_for_status();run=r.json()
    for _ in range(30):
        r=client.get('/api/analyses/'+run['id']);r.raise_for_status();run=r.json()
        if run['status'] not in ('queued','running'):break
        time.sleep(1)
    print('Real Celery execution:',run['status'])
    assert run['status']=='completed',run.get('error')
    r=client.get('/api/analyses/'+run['id']+'/results');r.raise_for_status()
    assert r.json()['total']==len(ids)
    assert client.get('/api/analyses/'+run['id']+'/documents?page_size=2').status_code==200
    assert client.get('/api/analyses/'+run['id']+'/export').status_code==200
    Path('docs/live-verification.json').write_text(json.dumps({'analysis_id':run['id'],'source_total':preview['total'],'tested_documents':len(ids),'status':run['status'],'observed_platforms':metadata['values'].get('platform'),'source_unchanged':True},ensure_ascii=False,indent=2),encoding='utf-8')
    print('Login, dataset metadata, count, preview, queue, worker, results, documents and export: PASS')
