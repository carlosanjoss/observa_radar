from types import SimpleNamespace
from itertools import product

from app.analyses.dictionary import dictionary
from app.analyses.lexical import run
from app.analyses.reading import reader
from app.analyses.snapshots import capture
from app.analyses.occurrences import index_concordance
from app.models.entities import AnalysisRun, DatasetRegistry, DatasetPermission
from test_security_adapter import client, login


def fixture_run(db, method, parameters, rows):
    db.add(DatasetRegistry(id='corpus',display_name='Fixture',source_schema='',source_table='ignored',is_active=True))
    db.add(DatasetPermission(user_id='RESEARCHER',dataset_id='corpus'))
    analysis=AnalysisRun(id='run',user_id='RESEARCHER',dataset_id='corpus',name='teste',
                         analysis_type=method,parameters=parameters,status='completed',document_count=len(rows))
    db.add(analysis)
    db.commit()
    capture(db,analysis,[rows],lambda *_:None)
    return analysis


def test_thousand_terms_and_pair_window():
    rows=[{'text':'palavra'+''.join(suffix)} for suffix in product('abcdefghij',repeat=3)]
    assert len(run(rows,{'max_terms':1000,'min_frequency':1})['terms'])==1000
    assert len(run(rows,{'min_frequency':1})['terms'])==100
    params={'normalization':'lemma','window':1,'min_frequency':1}
    result=run([{'text':'mulheres e mulher'}],params)
    assert result['terms']==[{'term':'mulher','frequency':2,'forms':{'mulheres':1,'mulher':1}}]
    grouped=run([{'text':'direito direita direitos'}],params)
    assert sum(t['frequency'] for t in grouped['terms'])==3
    assert {w for t in grouped['terms'] for w in t['forms']}=={'direita','direito','direitos'}
    read=reader(SimpleNamespace(analysis_type='lexical',parameters=params,result=result),'mulher',pair='VOTO')
    assert read({'text':'Mulheres e voto'})['hit_count']==2
    assert read({'text':'Mulher cidade voto'}) is None


def test_shared_and_filtered_dictionary_documents(client):
    web,db=client
    rows=[{'id':1,'text':'AÇÃO, acao! Cidade','platform':'P','layer2':['a','b']},
          {'id':2,'text':'cidade','platform':'P','layer2':['a']},{'id':3,'text':'vazio'}]
    p={'ignore_accents':True,'dimension':'platform_layer2','dictionaries':[
        {'name':'Um','terms':['ação','ausente']},{'name':'Dois','terms':['cidade']}]}
    a=fixture_run(db,'dictionary',p,rows)
    a.result=dictionary(rows,p)
    assert a.result['shared_documents']==1 and a.result['matching_documents']==2
    db.commit()
    login(web)
    body=web.get('/api/analyses/run/documents?matches=true&order=hits&page_size=1').json()
    assert body['total']==2 and body['items'][0]['hit_count']==3
    assert body['items'][0]['groups']==['P × a','P × b']
    filtered=web.get('/api/analyses/run/documents?matches=true&dictionary=Um').json()
    assert filtered['total']==1 and filtered['items'][0]['highlights']==['AÇÃO','acao']
    assert web.get('/api/analyses/run/documents').json()['total']==3


def test_index_category_term_day_and_full_document(client):
    web,db=client
    rows=[{'id':1,'text':'AÇÃO azul','layer2':['x','y'],'created_at':'2026-11-01T01:00:00Z'},
          {'id':2,'text':'acao verde','layer2':['x'],'created_at':'2026-11-03T01:00:00Z'}]
    a=fixture_run(db,'concordance',{'target_term':'acao','ignore_accents':True},rows)
    a.result=index_concordance(db,a,[rows],lambda *_:None)
    db.commit()
    login(web)
    response=web.get('/api/analyses/run/occurrences?order=random&category=y&term=acao&end=2026-11-01')
    assert response.json()['total']==1 and response.json()['items'][0]['term']=='AÇÃO'
    assert web.get('/api/analyses/run/documents?document_id=2').json()['items'][0]['text']=='acao verde'


def test_derived_topics_preserve_parent_and_export_labels(client):
    web,db=client
    rows=[{'id':i,'platform':'P','layer2':['a'],'text':'exemplo'} for i in (1,2,3)]
    a=fixture_run(db,'bertopic',{},rows)
    a.result={'topics':[{'id':k,'count':1,'terms':[{'term':'cidade','weight':0.8}],'proportion':1/3} for k in range(3)],
              'assignments':[{'topic_id':i-1,'document_id':str(i),'score':i/4} for i in (1,2,3)],
              'topic_crossings':{'platform':[{'topic_id':i,'value':'P','count':1} for i in range(3)]}}
    db.commit()
    login(web)
    path='/api/analyses/run'
    assert web.post(path+'/topics/0/validation',json={'human_label':'Voto','human_interpretation':'Leitura'}).status_code==201
    assert web.get(path+'/export').json()['result']['topics'][0]['topic_name']=='Voto'
    assert web.get('/api/studies/run/export').json()['results']['run']['topics'][0]['interpretation']=='Leitura'
    for payload in ({'target':2},{'pair':[0,1]}):
        child=web.post(path+'/topics/regroup',json=payload).json()['id']
        result=web.get('/api/analyses/'+child+'/results').json()
        assert len(result['topics'])==2
        assert sum(x['count'] for x in result['topic_crossings']['platform'])==3
        docs=web.get('/api/analyses/'+child+'/topics/0/documents?category=a&platform=P').json()
        assert docs['total']==2 and docs['items'][0]['topic_score']>.25
    assert len(web.get(path+'/results').json()['topics'])==3


def test_expression_forms_dates_and_historical_summary(client):
    web,db=client
    rows=[{'id':1,'text':'Pobre de direita, pobres de direita','layer2':['x','y'],'layer3':'N2',
           'platform':'A','created_at':'2026-11-01T01:00:00Z'}]
    a=fixture_run(db,'concordance',{'target_term':'pobre de direita','include_variants':True},rows)
    a.result=index_concordance(db,a,[rows],lambda *_:None)
    db.commit()
    login(web)
    body=web.get('/api/analyses/run/occurrences?order=right&page_size=1&summary=true').json()
    assert body['total']==2 and body['items'][0]['layer3']=='N2'
    assert a.result['documents_with_target']==1
    assert body['occurrence_summary']==a.result['occurrence_summary']=={
        'forms':{'pobre de direita':1,'pobres de direita':1},'day':{'2026-10-31':2},
        'layer2':{'x':2,'y':2},'platform':{'A':2}}


def test_recover_forms_from_preserved_corpus(client):
    web,db=client
    rows=[{'id':1,'text':'Mulheres e mulher'}]
    a=fixture_run(db,'lexical',{'normalization':'lemma'},rows)
    a.result={'terms':[{'term':'mulher','frequency':2}]}
    db.commit()
    login(web)
    assert web.get('/api/analyses/run/lexical-forms').json()=={'mulher':{'mulher':1,'mulheres':1}}
