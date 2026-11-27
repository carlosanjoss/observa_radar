from app.analyses.routes import presented_result
from app.models.entities import AnalysisRun


def test_legacy_descriptive_author_is_omitted_without_mutating_original():
    run=AnalysisRun(analysis_type='descriptive',result={'counts':{'author':{'profile':2},'layer3':{'N1':1}},'cross_dimensions':['author','layer3'],'contingency':[{'row':'profile','column':'N1','count':1}]})
    displayed=presented_result(run)
    assert 'author' not in displayed['counts']
    assert displayed['contingency']==[]
    assert run.result['counts']['author']=={'profile':2}
