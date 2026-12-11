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

def test_dictionary_without_grouping_uses_entire_corpus():
    rows = [{'text': 'pobre pobre'}, {'text': 'outro'}]
    result = dictionary(rows, {'terms': ['pobre'], 'dimension': ''})
    assert result['results'][0]['by_dimension'] == [{
        'dimension_value': 'Todo o recorte', 'count': 2, 'documents_with_term': 1,
        'total_documents': 2, 'frequency': 0.5,
    }]


def test_wordfish_rejects_oversized_dense_fit_before_starting_r(monkeypatch):
    from app.analyses import scaling, quality
    monkeypatch.setattr(scaling.shutil, 'which', lambda _: '/fixture/Rscript')
    monkeypatch.setattr(quality, 'vocabulary_diagnostics', lambda _: {'vocabulary_terms': 10_000_001})
    monkeypatch.setattr(scaling.subprocess, 'run', lambda *a, **k: pytest.fail('unexpected R process'))
    rows = [{'id': str(i), 'text': 'saúde pública'} for i in range(3)]
    with pytest.raises(ValueError, match='30 milhões de células'):
        scaling.run(rows, 'wordfish', {})


def test_legacy_reference_metadata_does_not_reveal_author_names(client):
    web, db = client
    db.add(DatasetRegistry(id='history-data',display_name='Controle',source_schema='',source_table='fixture',is_active=True))
    db.add(AnalysisRun(id='private-units',user_id='ADMIN',dataset_id='history-data',name='Controle',
        analysis_type='wordscores',status='completed',parameters={
            'unit':'author','references':{'raw-author':-1},'reference_lengths':{'raw-author':21},
            'reference_labels':{'raw-author':'raw-author'},
        }))
    db.commit()
    login(web, 'admin')
    for url in ('/api/analyses', '/api/analyses/private-units', '/api/analyses/private-units/export'):
        response = web.get(url)
        assert response.status_code == 200
        assert 'raw-author' not in response.text

def test_binary_evaluation_keeps_versions_and_excludes_unpaired_documents():
    from app.analyses.evaluation import BinaryEvaluation
    evaluator = BinaryEvaluation()
    assert evaluator.result() is None
    for row in (
        {'layer1': 'hate', 'human_layer1': 'não ódio', 'model_version': 'v1'},
        {'layer1': True, 'human_layer1': 'ódio', 'model_version': 'v1'},
        {'layer1': False, 'human_layer1': 'not_hate', 'model_version': 'v2'},
        {'layer1': 'ABSTAIN', 'human_layer1': 'ódio', 'model_version': 'v2'},
        {'layer1': 'hate', 'human_layer1': 'ódio'},
    ):
        evaluator.add(row)
    result = evaluator.result()
    assert result['documents'] == 5 and result['excluded'] == 2
    assert [(x['model_version'], x['paired'], x['error_rate']) for x in result['versions']] == [
        ('v1', 2, 0.5), ('v2', 1, 0),
    ]


def test_public_text_masks_handles_without_mutating_the_corpus():
    from app.analyses.units import public_document, public_occurrence
    row = {'id': '1', 'text': 'Olá @perfil-teste e https://instagram.com/outra', 'author': 'original'}
    assert public_document(row) == {'id': '1', 'text': 'Olá [perfil oculto] e [perfil oculto]'}
    assert row['text'].startswith('Olá @perfil-teste')
    token = public_occurrence({'left':'Olá @','term':'perfil','right':'aqui','author':'original'})
    assert token == {'left':'Olá ','term':'[perfil oculto]','right':'aqui'}


def test_wordfish_vocabulary_has_deterministic_size_and_keeps_rare_unit():
    from app.analyses.scaling import reduce_wordfish_vocabulary
    groups = {'a':['comum','frequente','abacaxi'], 'b':['comum','frequente','banana'],
              'c':['comum','frequente'], 'd':['exclusivo']}
    assert reduce_wordfish_vocabulary(groups,3) == {'comum','frequente','exclusivo'}

def test_evaluation_csv_requires_distinct_prediction_reference_and_version_columns():
    from app.datasets.csv_source import import_csv

    for mapping in (
        {'human_layer1': 0},
        {'human_layer1': 0, 'layer1': 0, 'model_version': 1},
    ):
        with pytest.raises(ValueError, match='colunas distintas'):
            import_csv(None, None, 'controle.csv', mapping, ['a','b','c'], iter(()))

def test_sparse_wordfish_requires_configured_runtime(monkeypatch):
    from app.analyses import scaling
    from app.core.config import settings

    monkeypatch.setattr(scaling.shutil, 'which', lambda _: '/fixture/Rscript')
    monkeypatch.setattr(settings, 'wordfish_sparse_r_library', '')
    rows = [{'id': str(i), 'text': 'saúde pública'} for i in range(3)]
    with pytest.raises(ValueError, match='esparso não está instalado'):
        scaling.run(rows, 'wordfish', {'wordfish_solver': 'sparse'})
