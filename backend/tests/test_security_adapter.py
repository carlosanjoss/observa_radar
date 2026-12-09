import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, MetaData, Table, Column, String, insert
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from app.db.session import Base, get_db
from app.models.entities import User, DatasetRegistry, DatasetPermission, AnalysisRun, AccessAuthorization
from app.auth.security import hash_password
from app.main import app
from app.datasets.adapter import DatasetAdapter
from app.core.config import settings

@pytest.fixture
def client():
    engine=create_engine('sqlite://',connect_args={'check_same_thread':False},poolclass=StaticPool,execution_options={'schema_translate_map':{'radar_app':None}})
    Base.metadata.create_all(engine)
    session=sessionmaker(engine,expire_on_commit=False)()
    for role in ('ADMIN','RESEARCHER'):
        session.add(User(id=role,email=role.lower()+'@test.org',name=role,role=role,password_hash=hash_password('correct horse battery')))
    session.add(AccessAuthorization(user_id='RESEARCHER',committee_reference='Fixture committee approval',coordination_reference='Fixture coordination approval',registered_by='ADMIN'))
    session.commit()
    app.dependency_overrides[get_db]=lambda: session
    settings.cookie_secure=False
    with TestClient(app) as client: yield client,session
    app.dependency_overrides.clear(); session.close()

def login(client,role='researcher'):
    return client.post('/api/auth/login',json={'email':role+'@test.org','password':'correct horse battery'})

def test_auth_rbac_activation_and_audit(client):
    web,db=client
    assert web.get('/api/auth/me').status_code==401
    assert login(web).status_code==200
    assert web.get('/api/admin/users').status_code==403
    assert login(web,'admin').status_code==200
    result=web.post('/api/admin/users',json={'name':'New','email':'new@test.org','password':'correct horse battery'})
    assert result.status_code==201 and 'password_hash' not in result.json()
    assert web.patch('/api/admin/users/RESEARCHER',json={'is_active':False}).status_code==200
    assert login(web).status_code==401
    assert any(a['action']=='user_updated' for a in web.get('/api/admin/audit').json())
    assert web.patch('/api/admin/users/ADMIN',json={'is_active':False}).status_code==422

def test_dataset_permission_and_ownership(client):
    web,db=client
    db.add(DatasetRegistry(id='data',display_name='Fixture only',source_schema='',source_table='texts',is_active=True))
    db.add(AnalysisRun(id='other',user_id='ADMIN',dataset_id='data',name='Private',analysis_type='lexical'))
    db.commit(); login(web)
    assert web.get('/api/datasets').json()==[]
    assert web.get('/api/analyses/other').status_code==404
    login(web,'admin')
    assert web.post('/api/admin/permissions',json={'user_id':'RESEARCHER','dataset_id':'data','allowed':True}).status_code==200
    login(web)
    assert len(web.get('/api/datasets').json())==1

def test_adapter_real_columns_filters_and_injection():
    engine=create_engine('sqlite://')
    table=Table('texts',MetaData(),Column('key',String,primary_key=True),Column('body',String),Column('platform',String),*[Column(f'l{i}',String) for i in range(1,5)])
    table.metadata.create_all(engine)
    with engine.begin() as connection:
        connection.execute(insert(table),[{'key':'1','body':'texto real teste','platform':'fixture','l1':'yes','l2':'original','l3':'N4','l4':'original'}])
    dataset=DatasetRegistry(source_schema='',source_table='texts',adapter_config={'id':'key','text':'body','platform':'platform',**{f'layer{i}':f'l{i}' for i in range(1,5)}})
    adapter=DatasetAdapter(dataset,engine)
    assert adapter.count({'layer1':'yes','layer2':'original','layer3':'N4','layer4':'original'})==1
    assert adapter.count({'keyword':"' OR 1=1 --"})==0
    assert adapter.records({},1)[0]['text']=='texto real teste'
    assert adapter.metadata()['values']['platform']==['fixture']
    with pytest.raises(ValueError): adapter.count({'invented':'anything'})
    dataset.adapter_config={'id':'does_not_exist'}
    with pytest.raises(ValueError): DatasetAdapter(dataset,engine)

def test_csrf_and_password_policy(client):
    web,_=client
    assert web.post('/api/auth/login',headers={'origin':'https://evil.invalid'},json={'email':'x','password':'x'}).status_code==403
    login(web,'admin')
    assert web.post('/api/admin/users',json={'name':'Weak','email':'weak@test.org','password':'123'}).status_code==422
    assert web.post('/api/auth/logout').status_code==200
    assert web.get('/api/auth/me').status_code==401


def test_csv_import_uses_only_mapped_columns_and_owner_permissions(client, monkeypatch):
    web, db = client
    monkeypatch.setattr('app.db.session.engine', db.get_bind())
    endpoint = '/api/datasets/csv?filename=amostra.csv&separator=semicolon'
    headers = {'Content-Type': 'text/csv'}
    content = 'Mensagem;Rede;Interno\n"Olá; mundo";Telegram;privado\n"Café";YouTube;privado\n'.encode('utf-8-sig')

    assert web.post(endpoint, content=content, headers=headers).status_code == 401
    assert login(web).status_code == 200
    sample = web.post(endpoint, content=content, headers=headers)
    assert sample.json()['columns'] == ['Mensagem', 'Rede', 'Interno']
    assert web.get('/api/datasets').json() == []
    invalid = web.post(endpoint, content=content, headers={**headers, 'X-CSV-Mapping': '{"text":99}'})
    assert invalid.status_code == 422
    result = web.post(endpoint, content=content, headers={**headers, 'X-CSV-Mapping': '{"text":0,"platform":1}'})
    assert result.status_code == 200
    dataset_id = result.json()['dataset']['id']
    assert result.json()['count'] == 2
    metadata = web.get(f'/api/datasets/{dataset_id}/metadata').json()
    assert set(metadata['fields']) == {'id', 'text', 'platform'}
    assert metadata['capabilities']['lexical']['available']
    preview = web.post('/api/corpus/preview', json={'dataset_id': dataset_id, 'filters': {'platform': ['Telegram']}})
    assert preview.json()['items'] == [{'id': 1, 'text': 'Olá; mundo', 'platform': 'Telegram'}]

    db.add(User(id='OTHER', email='other@test.org', name='Other', role='RESEARCHER',
                password_hash=hash_password('correct horse battery')))
    db.add(AccessAuthorization(user_id='OTHER', committee_reference='Fixture committee approval',
                               coordination_reference='Fixture coordination approval', registered_by='ADMIN'))
    db.commit()
    assert login(web, 'other').status_code == 200
    assert web.get('/api/datasets').json() == []
    assert web.get(f'/api/datasets/{dataset_id}/metadata').status_code == 403


def test_csv_preview_allows_truncated_sample_and_import_checks_size(client, monkeypatch):
    web, _ = client
    assert login(web).status_code == 200
    base = '/api/datasets/csv?filename=amostra.csv&separator=semicolon'
    headers = {'Content-Type': 'text/csv'}
    sample = b'Texto;Plataforma\nprimeiro;X\n"segundo\n'
    preview = web.post(base + '&partial=true', content=sample, headers=headers)
    assert preview.json() == {'columns': ['Texto', 'Plataforma'], 'samples': [['primeiro', 'X']]}
    importing = {**headers, 'X-CSV-Mapping': '{"text":0}'}
    assert web.post(base + '&partial=true', content=sample, headers=importing).status_code == 422
    monkeypatch.setattr('app.datasets.routes.MAX_CSV_BYTES', 10)
    assert web.post(base, content=sample, headers=importing).status_code == 413
    assert web.get('/api/datasets').json() == []

def test_preview_and_analysis_execution_contract(client,monkeypatch):
    web,db=client
    db.add(DatasetRegistry(id='data',display_name='Test fixture',source_schema='',source_table='fixture',is_active=True))
    db.add(DatasetPermission(user_id='RESEARCHER',dataset_id='data'))
    db.commit()
    class Adapter:
        columns={'id':None,'text':None}
        def __init__(self,*args): pass
        def count(self,filters): return 2
        def records(self,filters,limit,offset=0): return [{'id':'1','text':'fixture'}]
    monkeypatch.setattr('app.analyses.routes.DatasetAdapter',Adapter)
    monkeypatch.setattr('app.datasets.routes.DatasetAdapter',Adapter)
    from app.jobs.tasks import execute_analysis
    class Task: id='task-fixture'
    monkeypatch.setattr(execute_analysis,'delay',lambda _: Task())
    login(web)
    preview=web.post('/api/corpus/preview',json={'dataset_id':'data','filters':{}})
    assert preview.json()['total']==2
    created=web.post('/api/analyses',json={'name':'Fixture','dataset_id':'data','analysis_type':'lexical','parameters':{'stopwords':['exato']}})
    assert created.status_code==201
    identifier=created.json()['id']
    assert created.json()['status']=='queued'
    assert web.post(f'/api/analyses/{identifier}/cancel').json()['status']=='cancelled'
    assert web.post(f'/api/analyses/{identifier}/cancel').status_code==409
    assert web.get(f'/api/analyses/{identifier}/export').status_code==200
    assert web.post(f'/api/analyses/{identifier}/reproduce').json()['parameters']['stopwords']==['exato']

def test_result_documents_validation_and_author(client,monkeypatch):
    web,db=client
    db.add(DatasetRegistry(id='data',display_name='Test only',source_schema='',source_table='fixture',is_active=True))
    db.add(DatasetPermission(user_id='RESEARCHER',dataset_id='data'))
    db.add(AnalysisRun(id='done',user_id='RESEARCHER',dataset_id='data',name='Test',analysis_type='lda',status='completed',result={'topics':[{'id':0}],'assignments':[{'document_id':'doc','topic_id':0}]}))
    db.commit()
    class Adapter:
        def __init__(self,*args): pass
        def count(self,filters): return 1
        def records(self,filters,limit,offset=0): return [{'id':'doc','text':'test only'}]
    monkeypatch.setattr('app.analyses.routes.DatasetAdapter',Adapter)
    monkeypatch.setattr('app.datasets.routes.DatasetAdapter',Adapter)
    login(web)
    assert web.get('/api/analyses/done/results').json()['topics']==[{'id':0}]
    assert web.get('/api/analyses/done/documents').json()['total']==1
    assert web.get('/api/analyses/done/documents?page=0').status_code==422
    validation=web.post('/api/analyses/done/topics/0/validation',json={'human_label':'Test interpretation','human_interpretation':'Test only'})
    assert validation.status_code==201 and validation.json()['user_id']=='RESEARCHER'
    assert web.post('/api/analyses/done/topics/999/validation',json={'human_label':'Invalid','human_interpretation':''}).status_code==422
    assert any(a['action']=='topic_validated' for a in web.get('/api/activity').json())

def test_pagination_sessions_password(client):
    web,db=client
    login(web,'admin')
    assert web.get('/api/admin/users?page=2').json()==[]
    assert len(web.get('/api/admin/users?search=RESEARCHER').json())==1
    assert web.get('/api/admin/users/RESEARCHER').json()['id']=='RESEARCHER'
    assert web.get('/api/admin/analyses?page=0').status_code==422
    assert web.post('/api/admin/users/ADMIN/revoke-sessions').status_code==200
    assert web.get('/api/auth/me').status_code==401
    login(web)
    assert web.post('/api/auth/change-password',json={'current_password':'wrong','new_password':'a new secure password'}).status_code==400
    assert web.post('/api/auth/change-password',json={'current_password':'correct horse battery','new_password':'a new secure password'}).status_code==200
    assert web.get('/api/auth/me').status_code==401

def test_recovery_single_use_and_no_secrets_in_audit(client):
    web,_=client
    login(web,'admin')
    response=web.post('/api/admin/users/RESEARCHER/reset-password')
    assert response.status_code==200
    token=response.json()['reset_path'].split('token=')[1]
    assert token not in web.get('/api/admin/audit').text
    web.post('/api/auth/logout')
    payload={'token':token,'new_password':'a different secure password'}
    assert web.post('/api/auth/reset-password',json=payload).status_code==200
    assert web.post('/api/auth/reset-password',json=payload).status_code==400
    assert login(web).status_code==401
    assert web.post('/api/auth/login',json={'email':'researcher@test.org','password':payload['new_password']}).status_code==200

def test_institutional_approval_required_and_revocation(client):
    web,db=client
    login(web,'admin')
    created=web.post('/api/admin/users',json={'name':'Pending','email':'pending@test.org','password':'correct horse battery'}).json()
    assert web.put('/api/admin/access-policy',json={'url':'javascript:alert(1)'}).status_code==422
    assert web.put('/api/admin/access-policy',json={'url':'https://example.invalid/norma'}).status_code==200
    endpoint=f"/api/admin/users/{created['id']}/authorization"
    assert web.put(endpoint,json={'committee_reference':' ','coordination_reference':'Approved fixture'}).status_code==422
    assert login(web,'pending').status_code==403
    login(web,'admin')
    approved=web.put(endpoint,json={'committee_reference':'Committee fixture','coordination_reference':'Coordination fixture'})
    assert approved.status_code==200 and approved.json()['registered_by']=='ADMIN'
    assert approved.json()['policy_url']=='https://example.invalid/norma'
    assert login(web,'pending').status_code==200
    assert web.put(endpoint,json={'committee_reference':'Changed','coordination_reference':'Changed'}).status_code==403
    pending_cookie=web.cookies.get('radar_session')
    login(web,'admin')
    assert web.delete(endpoint).status_code==200
    assert login(web,'pending').status_code==403
    web.cookies.set('radar_session',pending_cookie)
    assert web.get('/api/auth/me').status_code in (401,403)

def test_units_picker_keeps_platform_identity_and_filters():
    from app.analyses.units import unit_key
    engine=create_engine('sqlite://')
    table=Table('texts',MetaData(),Column('id',String,primary_key=True),Column('text',String),Column('platform',String),Column('author',String))
    table.metadata.create_all(engine)
    records=[{'id':'1','text':'alpha peace','platform':'one','author':'Same name'},{'id':'2','text':'beta peace','platform':'two','author':'Same name'},{'id':'3','text':'no author','platform':'two','author':None}]
    with engine.begin() as c:c.execute(insert(table),records)
    adapter=DatasetAdapter(DatasetRegistry(source_schema='',source_table='texts',adapter_config={k:k for k in ['id','text','platform','author']}),engine)
    authors=adapter.units({},'author')['items']
    assert len(authors)==2 and authors[0]['id']!=authors[1]['id']
    assert {a['id'] for a in authors}=={unit_key(r,'author','platform_author') for r in records[:2]}
    assert adapter.units({'platform':'two'},'document','peace')['items'][0]['id']=='2'
    assert adapter.units({},'document',page_size=1)['has_more']
    assert adapter.units({},'document',page=2,page_size=1)['items'][0]['id']=='2'
    assert not adapter.units({},'document',search="' OR 1=1 --")['items']

def test_global_history_search_is_before_pagination_and_scoped(client):
    from datetime import datetime, timezone
    web,db=client
    db.add(DatasetRegistry(id='data',display_name='Fixture',source_schema='',source_table='fixture',is_active=True))
    for i in range(25):
        db.add(AnalysisRun(id=f'r{i}',user_id='RESEARCHER',dataset_id='data',name=f'Pesquisa {i}',analysis_type='network',status='completed',created_at=datetime(2026,1,1,tzinfo=timezone.utc)))
    db.add(AnalysisRun(id='private',user_id='ADMIN',dataset_id='data',name='Pesquisa privada',analysis_type='network',status='completed'))
    db.commit();login(web)
    found=web.get('/api/analyses',params={'search':'rede','include_total':True,'page':2}).json()
    assert found['total']==25 and len(found['items'])==5
    assert all(r['user_id']=='RESEARCHER' for r in found['items'])
    assert 'result' not in found['items'][0]
    assert web.get('/api/analyses',params={'search':'Pesquisa 24','include_total':True}).json()['total']==1
    assert web.get('/api/analyses',params={'search':"' OR 1=1 --",'include_total':True}).json()['total']==0
    assert web.get('/api/analyses',params={'search':'%','include_total':True}).json()['total']==0
    assert web.get('/api/analyses',params={'status':'failed','include_total':True}).json()['total']==0
    assert web.get('/api/analyses',params={'method':'lexical','include_total':True}).json()['total']==0
    assert web.get('/api/analyses',params={'start':'2026-01-01','end':'2026-01-01','include_total':True}).json()['total']==25
    assert web.get('/api/analyses',params={'start':'2026-02-01','end':'2026-01-01'}).status_code==422
    login(web,'admin')
    assert web.get('/api/admin/analyses',params={'search':'Pesquisa','include_total':True}).json()['total']==26
    assert isinstance(web.get('/api/admin/jobs').json(),list)

def test_chart_drilldown_intersects_original_corpus(client,monkeypatch):
    from sqlalchemy import DateTime,Boolean
    from datetime import datetime
    web,db=client
    engine=create_engine('sqlite://',connect_args={'check_same_thread':False},poolclass=StaticPool)
    table=Table('texts',MetaData(),Column('id',String,primary_key=True),Column('text',String),Column('platform',String),Column('created_at',DateTime),Column('layer1',Boolean))
    table.metadata.create_all(engine)
    with engine.begin() as c:
        c.execute(insert(table),[{'id':'a','text':'peace','platform':'one','created_at':datetime(2026,1,15),'layer1':True},{'id':'b','text':'peace','platform':'two','created_at':datetime(2026,1,15),'layer1':True},{'id':'c','text':'peace','platform':'one','created_at':datetime(2026,2,15),'layer1':False}])
    dataset=DatasetRegistry(id='drill-data',display_name='Fixture',source_schema='',source_table='texts',is_active=True,adapter_config={k:k for k in ['id','text','platform','created_at','layer1']})
    db.add(dataset);db.add(DatasetPermission(user_id='RESEARCHER',dataset_id=dataset.id))
    db.add(AnalysisRun(id='drill',user_id='RESEARCHER',dataset_id=dataset.id,name='Fixture',analysis_type='descriptive',status='completed',filters={'platform':'one','start_date':'2026-01-10','end_date':'2026-01-20'}))
    db.commit();monkeypatch.setattr('app.analyses.routes.DatasetAdapter',lambda dataset:DatasetAdapter(dataset,engine));login(web)
    endpoint='/api/analyses/drill/documents'
    assert web.get(endpoint,params={'dimension':'platform','value':'two'}).json()['total']==0
    r=web.get(endpoint,params={'dimension':'period','value':'2026-01'}).json()
    assert r['total']==1 and r['items'][0]['id']=='a'
    assert web.get(endpoint,params={'dimension':'period','value':'2026-02'}).json()['total']==0
    assert web.get(endpoint,params={'dimension':'keyword','value':'peace'}).json()['total']==1
    assert web.get(endpoint,params={'dimension':'layer1','value':'True'}).json()['total']==1
    assert web.get(endpoint,params={'dimension':'layer1','value':'False'}).json()['total']==0
    assert web.get(endpoint,params={'dimension':'period','value':'not-a-date'}).status_code==422
    assert web.get(endpoint,params={'dimension':'arbitrary','value':'x'}).status_code==422
    assert web.get(endpoint,params={'dimension':'keyword','value':"' OR 1=1 --"}).json()['total']==0
