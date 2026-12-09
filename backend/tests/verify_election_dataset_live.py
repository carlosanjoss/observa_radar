"""Read-only source check and authenticated API check for the election dataset."""
import json
from datetime import datetime
from zoneinfo import ZoneInfo
from sqlalchemy import select
from fastapi.testclient import TestClient
from app.main import app
from app.api.common import current_user
from app.db.session import SessionLocal
from app.models.entities import User,DatasetRegistry

with SessionLocal() as db:
    admin=db.scalar(select(User).where(User.role=='ADMIN',User.is_active==True))
    dataset=db.scalar(select(DatasetRegistry).where(DatasetRegistry.source_schema=='public',DatasetRegistry.source_table=='periodo_eleicoes_1_turno_bert'))
    assert admin and dataset and dataset.is_active and not dataset.adapter_config.get('archived')
    app.dependency_overrides[current_user]=lambda: admin
    try:
        with TestClient(app) as web:
            listed=web.get('/api/datasets')
            assert listed.status_code==200
            assert any(row['id']==dataset.id and row['display_name']=='Eleições 2026' for row in listed.json())
            metadata=web.get(f'/api/datasets/{dataset.id}/metadata')
            assert metadata.status_code==200
            info=metadata.json()
            assert info['default_filters']=={'start_date':'2026-09-30','end_date':'2026-10-31'}
            assert 'hate_probability' in info['fields']
            assert info['capabilities']['descriptive']['available']
            summary=web.get(f'/api/datasets/{dataset.id}/summary')
            assert summary.status_code==200
            preview=web.post('/api/corpus/preview',json={'dataset_id':dataset.id,'filters':info['default_filters'],'page':1,'page_size':5})
            assert preview.status_code==200
            data=preview.json()
            assert data['total']>0 and len(data['items'])==5
            focused=web.post('/api/corpus/preview',json={'dataset_id':dataset.id,'filters':{'start_date':'2026-10-06','end_date':'2026-10-11'},'page':1,'page_size':5})
            assert focused.status_code==200
            focused_count=focused.json()['total']
            assert focused_count>0
            for item in data['items']:
                stamp=datetime.fromisoformat(item['created_at']).astimezone(ZoneInfo('America/Sao_Paulo')).date().isoformat()
                assert '2026-09-30'<=stamp<='2026-10-31'
            print(json.dumps({'passed':True,'listed':True,'source_table':dataset.source_table,'total_table':summary.json()['total'],'default_period_documents':data['total'],'oct_06_to_11_documents':focused_count,'preview_rows':len(data['items']),'source_read_only':True}))
    finally:
        app.dependency_overrides.pop(current_user,None)
