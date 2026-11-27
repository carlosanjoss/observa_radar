from test_security_adapter import client,login
from test_workspace import setup_run
from app.analyses import snapshots
from app.models.entities import AnalysisRun,RunLifecycle

def test_continuing_study_reuses_exact_snapshot_and_rejects_changed_cut(client,monkeypatch):
    from app.jobs.tasks import execute_analysis
    web,db=client;run=setup_run(db);run.filters={'platform':'test'};db.commit()
    snapshots.capture(db,run,[[{'id':'one','text':'texto preservado','platform':'test'}]],lambda *_:None)
    class Adapter:
        columns={'id':1,'text':1}
        supports_network=True
        def __init__(self,*_):pass
        def count(self,*_):raise AssertionError('Não consultar fonte mutável ao continuar estudo')
    monkeypatch.setattr('app.analyses.routes.DatasetAdapter',Adapter)
    monkeypatch.setattr(execute_analysis,'delay',lambda _:type('Task',(),{'id':'queued'})())
    login(web)
    payload={'name':'Continuação','dataset_id':'data','source_analysis_id':run.id,'analysis_type':'lexical','filters':{}}
    response=web.post('/api/analyses',json=payload)
    assert response.status_code==201,response.text
    clone=response.json();assert clone['filters']==run.filters
    assert db.get(RunLifecycle,clone['id']).snapshot_id==run.id
    overview=web.get('/api/studies/'+clone['id']).json()
    assert overview['snapshot']['document_count']==1 and len(overview['analyses'])==2
    export=web.get('/api/studies/'+clone['id']+'/export').json()
    assert export['snapshot']['sha256']==overview['snapshot']['sha256']
    assert web.post('/api/analyses',json={**payload,'filters':{'platform':'other'}}).status_code==422
    assert web.post('/api/analyses',json={**payload,'analysis_type':'contrast','parameters':{'contrast_filters':{'platform':'other'}}}).status_code==422
    assert web.post('/api/analyses',json={**payload,'dataset_id':'other'}).status_code in (404,422)

def test_snapshot_documents_sort_by_model_score_and_random_stably(client):
    _,db=client;run=setup_run(db)
    rows=[{'id':'a','text':'a','hate_probability':0.2},{'id':'b','text':'b','hate_probability':0.9},{'id':'c','text':'c','hate_probability':None}]
    snapshots.capture(db,run,[rows],lambda *_:None)
    descending=snapshots.documents(db,run,1,3,order='score_desc')
    ascending=snapshots.documents(db,run,1,3,order='score_asc')
    random_first=snapshots.documents(db,run,1,3,order='random')
    random_again=snapshots.documents(db,run,1,3,order='random')
    assert [row['id'] for row in descending['items']]==['b','a','c']
    assert [row['id'] for row in ascending['items']]==['a','b','c']
    assert random_first['items']==random_again['items']
