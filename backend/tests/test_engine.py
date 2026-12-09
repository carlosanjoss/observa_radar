import pytest
from app.analyses.engine import run_analysis

@pytest.fixture
def records():
    return [{'id':'a','text':'paz justiça paz','platform':'Twitter','created_at':'2024-01-01','layer1':'hate','layer2':['A','B']}, {'id':'b','text':'justiça respeito','platform':'Reddit','created_at':'2024-02-02','layer1':'other','layer2':['A']}, {'id':'c','text':'respeito paz','platform':'Twitter','created_at':'2024-02-03','layer1':'hate','layer2':[]}]

def test_descriptive_multilabel_and_missing(records):
    r = run_analysis(records,'descriptive',{})
    assert r['total']==3
    assert r['counts']['platform']=={'Twitter':2,'Reddit':1}
    assert r['counts']['layer2']=={'A':2,'B':1,'(ausente)':1}
    assert r['time_series']==[{'period':'2024-01','count':1},{'period':'2024-02','count':2}]

def test_lexical_window_and_stopwords(records):
    r=run_analysis(records,'lexical',{'stopwords':['justiça'],'min_frequency':1,'window':1})
    assert {x['term']:x['frequency'] for x in r['terms']}=={'paz':3,'respeito':2}
    assert r['edges']==[{'source':'paz','target':'respeito','weight':1}]
    assert records[0]['text']=='paz justiça paz'

def test_empty_and_unconfigured(records, monkeypatch):
    with pytest.raises(ValueError,match='vazio'): run_analysis([],'lexical',{})
    monkeypatch.delenv('SENTIMENT_PROVIDER',raising=False)
    with pytest.raises(ValueError,match='não configurado'): run_analysis(records,'sentiment',{})
    with pytest.raises(ValueError,match='metadados'): run_analysis(records,'network',{})

def test_actual_edges_only(records):
    records[0].update(source_id='u1',target_id='u2')
    records[1].update(source_id='u1',target_id='u2')
    r=run_analysis(records,'network',{})
    assert r['interaction_count']==2
    assert r['edges']==[{'source':'u1','target':'u2','weight':2,'types':{'observed':2}}]

def test_lda_assigns_real_ids_reproducibly(records):
    p={'n_topics':2,'max_iter':3,'stopwords':[],'seed':42}
    a=run_analysis(records,'lda',p); b=run_analysis(records,'lda',p)
    assert a['topics']==b['topics']
    assert {x['document_id'] for x in a['assignments']}=={'a','b','c'}
    assert sum(t['count'] for t in a['topics'])==3

def test_fingerprint_detects_source_change(records):
    a=run_analysis(records,'descriptive',{})['provenance']['corpus_sha256']
    records[0]['text']='texto atualizado'
    assert a != run_analysis(records,'descriptive',{})['provenance']['corpus_sha256']

def test_crossing_requires_distinct_dimensions_and_deduplicates_labels(records):
    records[0]['layer2']=['A','B','A']
    with pytest.raises(ValueError):
        run_analysis(records,'descriptive',{'cross_dimensions':['layer2','layer2']})
    r=run_analysis(records,'descriptive',{'cross_dimensions':['platform','layer2']})
    counts={(row['row'],row['column']):row['count'] for row in r['contingency']}
    assert counts['Twitter','A']==1 and counts['Twitter','B']==1
