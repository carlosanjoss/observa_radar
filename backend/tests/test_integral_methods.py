"""Known counts, denominators and corpus boundaries for the research methods."""
import pytest
from app.analyses.concordance import concordance
from app.analyses.dictionary import dictionary
from app.analyses.engine import run_analysis
from app.analyses.contrast import contrast
from app.analyses.occurrences import index_concordance
from app.models.entities import AnalysisRun, DatasetRegistry, DatasetPermission
from test_security_adapter import client, login


def test_kwic_counts_all_matches_beyond_both_limits_and_preserves_original_offsets():
    rows = [{'id':i, 'text':'sem termo'} for i in range(510)]
    rows.extend([{'id':511, 'text':'Um          POBRE aqui. Pobre; user!', 'platform':'Telegram'},
                 {'id':512, 'text':'pobres! Um caso raro.', 'platform':'YouTube'}])
    result = concordance(rows, {'target_terms':['pobre','caso raro'], 'include_variants':True,'max_examples':1})
    assert result['total_matches'] == 4 and result['total_documents'] == 512
    assert result['examples'][0]['term'] == 'POBRE'
    assert result['examples'][0]['left'] == 'Um'
    assert 'user' not in {r['term'] for r in result['collocates']}
    assert all('logdice' in v for v in result['collocates'])


def test_dictionary_counts_every_token_and_distinct_documents_across_overlapping_groups():
    rows = [{'text':'Pobre, pobre; pobres e pessoa pobre.', 'layer2':['a','b','a']},
            {'text':'Ninguém.', 'layer2':['a']},
            {'text':None, 'layer2':['b']}]
    result = dictionary(rows, {'dimension':'layer2', 'dictionaries':[
        {'name':'Classe','terms':['pobre;pobre','pessoa pobre']},
        {'name':'Prefixos','terms':['pobr*']},
    ]})
    assert result['overlapping_groups'] and result['matched_term_count'] == 2
    assert result['terms'] == ['pobre','pessoa pobre']
    assert result['results'][0]['total_count'] == 3
    for group in result['results'][0]['by_dimension']:
        assert (group['count'], group['documents_with_term'], group['frequency']) == (3,1,.5)
    assert result['dictionaries'][1]['results'][0]['total_count'] == 4
    assert result['documents_with_term'] == 1


def test_lda_excludes_empty_rows_from_model_and_topic_proportions():
    records=[{'id':str(i),'text':value,'created_at':'2026-11-01T01:00:00+00:00','layer2':['a','b']} for i,value in
             enumerate(['de a o',None,'livros azuis','árvores verdes','árvore enorme'])]
    out=run_analysis(records,'lda',{'n_topics':2,'max_iter':2,'normalization':'lemma'})
    assert out['excluded_documents']==2 and out['eligible_documents']==3
    assert len(out['assignments'])==3
    assert sum(t['proportion'] for t in out['topics'])==pytest.approx(1)
    assert {r['value'] for r in out['topic_crossings']['day']}=={'2026-10-31'}
    assert sum(r['count'] for r in out['topic_crossings']['layer2'])==6
    assert out['topics'][0]['algorithmic_topic']=='Tópico 1'


def test_symmetric_pmi_and_null_text():
    result=run_analysis([{'id':1,'text':'alfa beta'},{'id':2,'text':'alfa beta'},{'id':3,'text':None}],
                        'lexical',{'window':1,'min_frequency':1})
    assert result['display_edges'][0]['pmi']==1
    assert result['excluded_documents']==1 and 'none' not in {t['term'] for t in result['terms']}


def test_contrast_proportion_counts_documents_and_reaches_last_record():
    a=[{'text':'foo foo foo'}]
    b=[{'text':'quadro'}]*100000+[{'text':'fim'}]
    result=contrast(a,b,{'top_n':5})
    terms={r['term']:r for r in result['results']}
    assert terms['foo']['prop_a']==1 and terms['foo']['freq_a']==3
    assert terms['fim']['docs_b']==1 and result['docs_b']==100001


def test_kwic_index_sorts_and_filters_before_pagination(client):
    web,db=client
    db.add(DatasetRegistry(id='corpus',display_name='Fixture',source_schema='',source_table='ignored',is_active=True))
    db.add(DatasetPermission(user_id='RESEARCHER',dataset_id='corpus'))
    run=AnalysisRun(id='kwic',user_id='RESEARCHER',dataset_id='corpus',name='teste',analysis_type='concordance',
                    parameters={'target_term':'pobre','max_examples':1},status='completed')
    db.add(run);db.commit()
    rows=[{'id':'1','text':'z pobre','platform':'A'},{'id':'2','text':'a pobre','platform':'A'},
          {'id':'3','text':'b pobre','platform':'B'}]
    run.result=index_concordance(db,run,[rows],lambda *_:None)
    db.commit();login(web)
    resp=web.get('/api/analyses/kwic/occurrences',params={'page_size':1,'page':2,'platform':'A','order':'left'})
    assert resp.status_code==200,resp.text
    assert resp.json()['items'][0]['document_id']=='1' and resp.json()['total']==2
