"""Run inside backend: verify real source and a bounded, labelled network job."""
import json,secrets,time
from datetime import timedelta
import httpx
from sqlalchemy import select,delete
from app.db.session import SessionLocal
from app.models.entities import User,UserSession,DatasetRegistry,AuditLog,now
from app.auth.security import token_hash
from app.datasets.adapter import DatasetAdapter
with SessionLocal() as db:
    user=db.scalar(select(User).where(User.role=='ADMIN',User.is_active==True).order_by(User.created_at))
    dataset=db.scalar(select(DatasetRegistry).where(DatasetRegistry.source_table=='analise_bert_fonte'))
    adapter=DatasetAdapter(dataset)
    ids=[r['id'] for r in adapter.records({'kind':'comment'},limit=1000,fields=['id'])]
    token=secrets.token_urlsafe(48);digest=token_hash(token)
    db.add(UserSession(token_hash=digest,user_id=user.id,expires_at=now()+timedelta(minutes=10)))
    db.add(AuditLog(user_id=user.id,action='VERIFY_SOURCE_NETWORK',resource_id=dataset.id,details={'documents':len(ids),'technical_verification':True}))
    db.commit();dataset_id=dataset.id
try:
    with httpx.Client(base_url='http://localhost:8000',cookies={'radar_session':token},timeout=120) as client:
        response=client.get('/api/datasets');response.raise_for_status()
        assert any(d['source_table']=='analise_bert_fonte' for d in response.json())
        assert not any(d['source_table']=='periodo_eleicoes_1_turno_bert' for d in response.json())
        response=client.get(f'/api/datasets/{dataset_id}/metadata');response.raise_for_status();meta=response.json()
        assert meta['capabilities']['network']['available']
        print('Network enabled. Real platforms:',meta['values']['platform'])
        categories=meta['values']['layer2'][:2]
        response=client.post('/api/corpus/preview',json={'dataset_id':dataset_id,'filters':{'layer2':categories},'page_size':2});response.raise_for_status()
        preview=response.json()
        assert all(set(r['layer2'])&set(categories) for r in preview['items'])
        print('Real multiple-category preview: PASS; matched documents:',preview['total'])
        response=client.post('/api/analyses',json={'name':'Verificação técnica — rede da analise_bert_fonte (1000 documentos)','dataset_id':dataset_id,'analysis_type':'network','filters':{'id':ids},'parameters':{},'stopwords':[]});response.raise_for_status();run=response.json()
        for _ in range(60):
            response=client.get('/api/analyses/'+run['id']);response.raise_for_status();run=response.json()
            if run['status'] not in ['running','queued']:break
            time.sleep(1)
        assert run['status']=='completed',run.get('error')
        result=client.get('/api/analyses/'+run['id']+'/results').json()
        assert result['interaction_count']>0
        assert result['coverage']['selected_documents']==len(ids)
        print(json.dumps({'analysis_id':run['id'],'status':run['status'],'nodes':len(result['nodes']),'edges':len(result['edges']),'coverage':result['coverage']},ensure_ascii=False))
finally:
    with SessionLocal() as db:db.execute(delete(UserSession).where(UserSession.token_hash==digest));db.commit()
