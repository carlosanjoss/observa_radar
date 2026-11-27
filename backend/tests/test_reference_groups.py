import pytest

from app.analyses.scaling import _group_matches, _validate_groups, run


def test_group_filters_intersect_without_inventing_missing_dates():
    record={'id':'a','platform':'instagram','layer2':['political','racism'],'created_at':'2026-10-10T12:00:00','text':'Mensagem sobre política'}
    assert _group_matches(record,{'platform':'instagram','layer2':'political','start_date':'2026-10-01','end_date':'2026-10-31','keyword':'POLÍTICA'})
    assert not _group_matches(record,{'layer2':'aporophobia'})
    assert not _group_matches({**record,'created_at':None},{'start_date':'2026-10-01'})


def test_reference_group_requires_explicit_valid_filter():
    with pytest.raises(ValueError,match='pelo menos um filtro'):
        _validate_groups([{'id':'a','position':-1}])
    with pytest.raises(ValueError,match='Período'):
        _validate_groups([{'id':'a','position':-1,'start_date':'2026-11-01','end_date':'2026-10-01'}])


def test_wordscores_uses_group_members_as_references():
    records=[
        {'id':'a','platform':'instagram','layer2':['political'],'created_at':'2026-10-01','text':'saude saude hospital escola ensino ensino cuidado'},
        {'id':'b','platform':'instagram','layer2':['political'],'created_at':'2026-10-02','text':'saude escola escola cuidado hospital ensino'},
        {'id':'c','platform':'youtube','layer2':['political'],'created_at':'2026-10-03','text':'ensino escola cuidado economia emprego hospital'},
        {'id':'d','platform':'youtube','layer2':['racism'],'created_at':'2026-10-04','text':'economia emprego mercado cuidado ensino mercado'},
        {'id':'e','platform':'tiktok','layer2':['racism'],'created_at':'2026-10-05','text':'economia mercado mercado emprego renda renda'},
        {'id':'f','platform':'tiktok','layer2':['racism'],'created_at':'2026-10-06','text':'emprego emprego economia renda mercado mercado'},
    ]
    result=run(records,'wordscores',{'stopwords':[],'reference_groups':[{'id':'early','platform':'instagram','position':-1},{'id':'late','platform':'tiktok','position':1}]})
    assert result['references']=={'a':-1,'b':-1,'e':1,'f':1}
    assert [g['document_count'] for g in result['reference_groups']]==[2,2]
    assert len(result['positions'])==6


def test_conflicting_reference_groups_fail_before_model():
    records=[{'id':str(i),'platform':'same','layer2':['political'],'text':'termos de teste suficientes para o cálculo'} for i in range(3)]
    with pytest.raises(ValueError,match='conflitantes'):
        run(records,'wordscores',{'stopwords':[],'reference_groups':[{'id':'one','platform':'same','position':-1},{'id':'two','layer2':'political','position':1}]})
