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

def test_snapshot_score_order_with_ties_nulls_and_invalid_floats_across_pages(client):
    web,db=client
    run=setup_run(db)
    rows = [
        {'id':'z','hate_probability':None}, {'id':'e','hate_probability':0.4},
        {'id':'d','hate_probability':'NaN','layer3':'N2'}, {'id':'b','hate_probability':0.4},
        {'id':'c','hate_probability':'Infinity'}, {'id':'a','hate_probability':0.0},
    ]
    snapshot=snapshots.capture(db,run,[rows[:3],rows[3:]],lambda *_:None)
    original_hash=snapshot.sha256
    login(web)
    pages=[web.get('/api/analyses/snap/documents',params={'order':'score_asc','page':p,'page_size':2}) for p in (1,2,3)]
    for page in pages:
        assert page.status_code == 200
        assert page.json()['total'] == len(rows)
        assert page.json()['snapshot_id'] == run.id
    rendered=[item for page in pages for item in page.json()['items']]
    assert [(row['id'],row['hate_probability']) for row in rendered] == [('a',0),('b',.4),('e',.4),('c',None),('d',None),('z',None)]
    selection=web.get('/api/analyses/snap/documents',params={'dimension':'layer3','value':'N2','order':'score_asc'})
    assert selection.status_code == 200 and [row['id'] for row in selection.json()['items']] == ['d']
    assert snapshot.sha256 == original_hash
    assert [row['id'] for row in snapshots.documents(db,run,1,6)['items']] == [row['id'] for row in rows]


def test_wordfish_preview_truncates_whole_words_and_masks_accounts():
    from app.analyses.units import text_preview
    assert text_preview('primeiro segundo terceiro',14) == 'primeiro…'
    assert text_preview('um @perfil',20) == 'um [perfil oculto]'
    assert text_preview('x'*301) == 'Prévia abreviada por conter um termo muito longo.'

def test_wordfish_unit_picker_prefers_the_preserved_corpus(client,monkeypatch):
    web,db=client
    run=setup_run(db)
    snapshots.capture(db,run,[[{'id':'1','text':'Texto preservado @perfil','platform':'qa'}, {'id':'2','text':'Outro texto'}]],lambda *_:None)
    def unexpected_source(*args):
        raise AssertionError('Consultou uma fonte mutável')
    monkeypatch.setattr('app.datasets.routes.DatasetAdapter',unexpected_source)
    login(web)
    response=web.post('/api/corpus/units',json={
        'dataset_id':run.dataset_id,'source_analysis_id':run.id,'search':'preservado',
    })
    assert response.status_code == 200
    assert response.json()['items'][0]['text'] == 'Texto preservado [perfil oculto]'
    assert [item['id'] for item in response.json()['items']] == ['1']
