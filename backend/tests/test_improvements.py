import numpy as np
from test_security_adapter import client,login
from test_workspace import setup_run

def test_disk_corpus_reiterates_and_lexical_crosses_batches(tmp_path):
    from app.analyses.disk_corpus import spool,DiskCorpus
    from app.analyses.lexical import run
    events=[];path=str(tmp_path/'corpus.sqlite')
    assert spool(path,({'id':str(i),'text':'ciência pesquisa'} for i in range(1003)),lambda *args:events.append(args))==1003
    corpus=DiskCorpus(path)
    try:
        assert corpus[-1]['id']=='1002'
        assert len(list(corpus))==len(list(corpus))==1003
        result=run(corpus,{'min_frequency':1,'max_terms':10,'window':2})
        assert {x['term']:x['frequency'] for x in result['terms']}=={'ciência':1003,'pesquisa':1003}
        assert events[-1][2]['processed_documents']==1003
    finally:corpus.close()

def test_network_types_self_loops_and_metadata():
    from app.analyses.network import run
    rows=[{'id':'1','source_id':'a','target_id':'a','source_actor':{'id':'a','label':'Nome','identity_basis':'author_id'},'interaction_type':'reply'}, {'id':'2','source_id':'a','target_id':'a','interaction_type':'share'}]
    result=run(rows,{})
    assert result['edges'][0]['types']=={'reply':1,'share':1}
    assert result['nodes'][0]['label']=='Nome'
    assert result['nodes'][0]['weighted_degree']==4

def test_long_text_keeps_final_tokens_and_short_batch_order(tmp_path):
    import torch
    from app.analyses.embeddings import encode_documents
    class Tokenizer:
        def num_special_tokens_to_add(self,**kw):return 2
        def __call__(self,text,**kw):return {'input_ids':[int(x) for x in text.split()]}
        def prepare_for_model(self,ids,**kw):return {'input_ids':ids}
        def pad(self,rows,**kw):
            # Each fake chunk is represented by its mean, preserving true content weights.
            return {'means':torch.tensor([[sum(r['input_ids'])/len(r['input_ids'])] for r in rows])}
    class Model:
        max_seq_length=5;tokenizer=Tokenizer();device='cpu'
        def eval(self):pass
        def get_sentence_embedding_dimension(self):return 1
        def encode(self,texts,**kw):return np.asarray([[sum(map(int,t.split()))/len(t.split())] for t in texts])
        def __call__(self,features):return {'sentence_embedding':features['means']}
    matrix,policy=encode_documents(Model(),[{'text':'2'},{'text':'1 2 3 4 5 6 70'},{'text':'8 10'}],str(tmp_path/'embeddings.bin'))
    np.testing.assert_allclose(matrix[:,0],[2,13,9])
    assert policy['chunks']==5 and policy['long_documents']==1
    del matrix

def test_topic_diagnostics_separates_outliers():
    from app.analyses.topic_quality import diagnostics
    result=diagnostics([{'id':-1,'count':2},{'id':0,'count':3,'terms':[{'term':'a'},{'term':'b'}]},{'id':1,'count':5,'terms':[{'term':'a'},{'term':'c'}]}],10)
    assert result['outlier_fraction']==.2 and result['small_topics']==[0]
    assert result['overlap_candidates'][0]['shared_terms']==['a']

def test_tag_edits_private_and_validated(client):
    web,db=client;setup_run(db);login(web)
    project=web.post('/api/projects',json={'name':'Projeto'}).json()
    url='/api/projects/'+project['id']
    assert web.patch(url,json={'name':'Editado','tags':[' x ','x']}).json()['tags']==['x']
    assert web.patch(url,json={'name':'Editado','tags':['x'*41]}).status_code==422
    note=web.post('/api/analyses/snap/annotations',json={'chart_id':'topics','text':'Primeira'}).json()
    note_url='/api/analyses/snap/annotations/'+note['id']
    assert web.patch(note_url,json={'chart_id':'topics','text':'Revisada','tags':['revisar']}).json()['text']=='Revisada'
    login(web,'admin')
    assert web.patch(url,json={'name':'Negado'}).status_code==404
    assert web.patch(note_url,json={'chart_id':'topics','text':'Negado'}).status_code==404

def test_operations_requires_admin(client,monkeypatch):
    web,db=client;login(web)
    assert web.get('/api/admin/operations').status_code==403
    class Workers:
        def ping(self):return {'fixture':{'ok':'pong'}}
    monkeypatch.setattr('app.jobs.tasks.celery_app.control.inspect',lambda **_:Workers())
    login(web,'admin')
    response=web.get('/api/admin/operations')
    assert response.status_code==200 and response.json()['workers_responding']==1

def test_scaling_rejects_nonfinite_or_missing_positions(monkeypatch):
    import json,pytest
    from types import SimpleNamespace
    from app.analyses.scaling import run
    monkeypatch.setattr('app.analyses.scaling.shutil.which',lambda _: '/fake/Rscript')
    rows=[{'id':str(i),'text':'pesquisa ciência dados'} for i in range(3)]
    for positions in ([{'unit':str(i),'position':None} for i in range(3)],[{'unit':'0','position':1}], [{'unit':str(i),'position':float('inf')} for i in range(3)]):
        monkeypatch.setattr('app.analyses.scaling.subprocess.run',lambda *a,**k:SimpleNamespace(returncode=0,stdout=json.dumps({'positions':positions})))
        with pytest.raises(ValueError,match='posições finitas'):run(rows,'wordfish',{'direction':['0','2']})

def test_scaling_quality_detects_identity_errors_and_keeps_zero():
    from app.analyses.quality import scaling_quality,vocabulary_diagnostics
    assert scaling_quality({'positions':[{'unit':'a','position':0}]},['a'])['status']=='valid'
    for rows in ([{'unit':'a','position':True}],[{'unit':'a','position':1},{'unit':'a','position':2}],[{'unit':'unexpected','position':1}]):
        assert scaling_quality({'positions':rows},['a'])['status']=='invalid'
    assert vocabulary_diagnostics({'a':['x'],'b':['x','y'],'c':['z']})=={'units':3,'vocabulary_terms':3,'shared_terms':1,'empty_units':0,'vocabulary_components':2}

def test_legacy_invalid_result_is_flagged_without_rewriting(client):
    from test_workspace import setup_run
    web,db=client;run=setup_run(db);run.analysis_type='wordfish';run.result={'positions':[{'unit':'a','position':None}]};db.commit();login(web)
    assert web.get('/api/analyses/snap').json()['result_integrity']['status']=='invalid'
    assert web.get('/api/analyses/snap/results').json()['integrity']['finite_positions']==0
    exported=web.get('/api/analyses/snap/export?format=json').json()
    assert exported['result']['integrity']['status']=='invalid'
    assert exported['result']['positions'][0]['position'] is None
    assert 'invalid' in web.get('/api/analyses/snap/export?format=csv').text
    db.refresh(run);assert run.status=='completed' and 'integrity' not in run.result
