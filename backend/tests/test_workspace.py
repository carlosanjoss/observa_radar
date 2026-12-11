from test_security_adapter import client,login
from app.models.entities import DatasetRegistry,DatasetPermission,AnalysisRun,RunLifecycle
from app.analyses import snapshots

def test_unlimited_corpus_accepts_more_than_previous_caps(client,monkeypatch):
    from app.core.config import settings
    from app.jobs.tasks import execute_analysis
    web,db=client;setup_run(db);login(web)
    class Adapter:
        columns={'id':None,'text':None}
        supports_network=True
        def __init__(self,*args):pass
        def count(self,filters):return 4000000
    monkeypatch.setattr('app.analyses.routes.DatasetAdapter',Adapter)
    monkeypatch.setattr(settings,'max_corpus_documents',0)
    monkeypatch.setattr(settings,'max_descriptive_documents',0)
    monkeypatch.setattr(execute_analysis,'delay',lambda _:type('Task',(),{'id':'fixture'})())
    for method in ('descriptive','lexical','network','lda'):
        response=web.post('/api/analyses',json={'name':'Unlimited fixture','dataset_id':'data','analysis_type':method})
        assert response.status_code==201
        assert response.json()['document_count']==4000000
    monkeypatch.setattr(settings,'max_corpus_documents',100000)
    assert web.post('/api/analyses',json={'name':'Configured cap','dataset_id':'data','analysis_type':'lexical'}).status_code==422

def setup_run(db):
    db.add(DatasetRegistry(id='data',display_name='Fixture',source_schema='',source_table='fixture',is_active=True))
    db.add(DatasetPermission(user_id='RESEARCHER',dataset_id='data'))
    run=AnalysisRun(id='snap',user_id='RESEARCHER',dataset_id='data',name='Fixture',analysis_type='descriptive',status='completed',parameters={})
    db.add(run);db.commit();return run

def test_snapshot_replay_never_queries_source(client,monkeypatch):
    web,db=client;run=setup_run(db)
    records=[{'id':'one','text':'Texto preservado','platform':'one','layer2':['a','b'],'created_at':'2026-01-10'}]
    snap=snapshots.capture(db,run,[records],lambda *_:None)
    digest=snap.sha256
    records[0]['text']='Changed source'
    assert snapshots.capture(db,run,[[{'id':'changed'}]],lambda *_:None).sha256==digest
    def forbidden(*_):raise AssertionError('Snapshot must not read mutable source')
    monkeypatch.setattr('app.analyses.routes.DatasetAdapter',forbidden)
    from app.jobs.tasks import execute_analysis
    monkeypatch.setattr(execute_analysis,'delay',lambda _:type('Task',(),{'id':'test'})())
    login(web)
    endpoint='/api/analyses/snap/documents'
    assert web.get(endpoint).json()['items'][0]['text']=='Texto preservado'
    assert web.get(endpoint,params={'dimension':'layer2','value':'b'}).json()['total']==1
    assert web.get(endpoint,params={'dimension':'period','value':'bad'}).status_code==422
    assert web.get(endpoint,params={'dimension':'platform','value':'two'}).json()['total']==0
    clone=web.post('/api/analyses/snap/reproduce').json()
    assert db.get(RunLifecycle,clone['id']).snapshot_id=='snap'
    assert web.get('/api/analyses/'+clone['id']+'/documents').json()['items'][0]['id']=='one'

def test_research_state_projects_notes_are_private(client):
    web,db=client;setup_run(db);login(web)
    assert web.put('/api/workspace/state/draft',json={'value':{'name':'private'}}).status_code==200
    assert web.put('/api/workspace/state/unknown',json={'value':{}}).status_code==422
    project=web.post('/api/projects',json={'name':'Private project'}).json()
    note=web.post('/api/analyses/snap/annotations',json={'chart_id':'temporal','text':'Human interpretation'}).json()
    assert web.put('/api/projects/'+project['id']+'/analyses/snap').status_code==200
    assert len(web.get('/api/projects/'+project['id']).json()['analyses'])==1
    login(web,'admin')
    assert web.get('/api/workspace/state/draft').json()['value'] is None
    assert web.get('/api/projects/'+project['id']).status_code==404
    assert web.get('/api/analyses/snap/annotations').json()==[]
    assert web.delete('/api/analyses/snap/annotations/'+note['id']).status_code==404
    login(web)
    assert web.delete('/api/workspace/state/draft').status_code==200
    assert web.get('/api/workspace/state/draft').json()['value'] is None

def test_streaming_matches_materialized_multilabel():
    from app.analyses.descriptive import run
    from app.analyses.streaming import describe
    records=[{'id':str(i),'layer2':['a','b','a'],'platform':'x' if i%2 else 'y','created_at':'2026-01-10'} for i in range(203)]
    expected=run(records,{'cross_dimensions':['platform','layer2']})
    actual=describe((records[i:i+17] for i in range(0,len(records),17)),{'cross_dimensions':['platform','layer2']},lambda *_:None)
    for key in expected:
        if key!='notes':assert actual[key]==expected[key]

def test_corrupt_snapshot_fails_integrity_check(client):
    import gzip,json,pytest
    from app.models.entities import CorpusChunk
    _,db=client;run=setup_run(db)
    snapshots.capture(db,run,[[{'id':'1','text':'original'}]],lambda *_:None)
    chunk=db.get(CorpusChunk,('snap',0));chunk.payload=gzip.compress(json.dumps([{'id':'1','text':'modified'}]).encode());db.commit()
    with pytest.raises(ValueError,match='integridade'):list(snapshots.batches(db,'snap'))

def test_cancellation_stops_child():
    from app.jobs.isolated import compute
    import pytest
    def cancel(stage,*_):
        if stage=='Iniciando método' or stage.startswith('Calculando'):raise InterruptedError('Cancelled')
    with pytest.raises(InterruptedError):compute([{'id':'1','text':'fixture'}],'descriptive',{}, {},cancel)

def test_isolated_method_returns_real_result():
    from app.jobs.isolated import compute
    result=compute([{'id':'1','text':'pesquisa dados ciência'},{'id':'2','text':'pesquisa dados análise'}],'lexical',{}, {},lambda *_:None)
    assert any(t['term']=='pesquisa' and t['frequency']==2 for t in result['terms'])

def test_recovery_rejects_recent_and_reuses_preserved_corpus(client,monkeypatch):
    from datetime import timedelta
    from app.models.entities import now
    from app.jobs.tasks import execute_analysis
    web,db=client;run=setup_run(db)
    snapshots.capture(db,run,[[{'id':'x','text':'fixture'}]],lambda *_:None)
    run.status='running';life=RunLifecycle(analysis_id=run.id);db.add(life);db.commit();login(web)
    assert web.post('/api/analyses/snap/recover').status_code==409
    life.heartbeat_at=now()-timedelta(minutes=11);db.commit()
    monkeypatch.setattr(execute_analysis,'delay',lambda _:type('Task',(),{'id':'test'})())
    response=web.post('/api/analyses/snap/recover')
    assert response.status_code==201
    assert db.get(AnalysisRun,'snap').status=='cancelled'
    assert db.get(RunLifecycle,response.json()['id']).snapshot_id=='snap'

def test_worker_replays_snapshot_to_completion(client,monkeypatch):
    from sqlalchemy.orm import sessionmaker
    from app.jobs.tasks import execute_analysis
    web,db=client;run=setup_run(db)
    snapshots.capture(db,run,[[{'id':'x','text':'fixture','platform':'one','layer1':True,'human_layer1':False,'model_version':'fixture-v1'}]],lambda *_:None)
    run.status='queued';db.commit()
    monkeypatch.setattr('app.jobs.tasks.SessionLocal',sessionmaker(db.get_bind(),expire_on_commit=False))
    assert execute_analysis.run('snap')['status']=='completed'
    db.expire_all();finished=db.get(AnalysisRun,'snap')
    assert finished.result['snapshot']['document_count']==1
    assert finished.result['counts']['platform']=={'one':1}
    evaluation = finished.result['classification_evaluation']['a']
    assert evaluation['versions'] == [{'model_version':'fixture-v1','paired':1,'errors':1,'error_rate':1.0}]

def test_network_uses_only_links_preserved_with_the_corpus(client, monkeypatch):
    from sqlalchemy.orm import sessionmaker
    from app.jobs.tasks import execute_analysis

    _, db = client
    source = setup_run(db)
    row = {'id': 'child', 'text': 'Resposta', 'platform': 'qa',
           'network_exclusion': None, 'source_id': 'actor-a', 'target_id': 'actor-b',
           'target_document_id': 'outside', 'interaction_type': 'reply'}
    snapshot = snapshots.capture(db, source, [[row]], lambda *_: None)
    network = AnalysisRun(id='network-reuse', user_id=source.user_id, dataset_id=source.dataset_id,
                          name='Rede', analysis_type='network', status='queued')
    db.add(network)
    db.add(RunLifecycle(analysis_id=network.id, snapshot_id=snapshot.analysis_id))
    db.commit()
    monkeypatch.setattr('app.jobs.tasks.SessionLocal', sessionmaker(db.get_bind(), expire_on_commit=False))
    def unexpected(*_args, **_kwargs):
        raise AssertionError('A reprodução consultou a fonte atual')
    monkeypatch.setattr('app.datasets.adapter.DatasetAdapter', unexpected)
    assert execute_analysis.run(network.id)['status'] == 'completed'
    db.refresh(network)
    assert network.result['snapshot']['id'] == snapshot.analysis_id
    assert network.result['coverage']['interactions_with_parent_outside_corpus'] == 1
    assert len(network.result['edges']) == 1

def test_legacy_hierarchy_snapshot_reports_missing_links_before_dispatch(client, monkeypatch):
    web, db = client
    run = setup_run(db)
    dataset = db.get(DatasetRegistry, run.dataset_id)
    dataset.adapter_config = {'network': {'resolver': 'source_hierarchy'}}
    snapshots.capture(db, run, [[{'id': '1', 'text': 'Original'}]], lambda *_: None)
    login(web)

    class Adapter:
        supports_network = True
        def __init__(self, *_): pass

    monkeypatch.setattr('app.analyses.routes.DatasetAdapter', Adapter)
    response = web.post('/api/analyses', json={
        'name': 'Rede legada', 'dataset_id': run.dataset_id,
        'source_analysis_id': run.id, 'analysis_type': 'network',
    })
    assert response.status_code == 409
    assert 'antes do registro de vínculos' in response.json()['detail']
