from app.jobs.isolated import compute


def test_network_isolation_accepts_optional_contrast_argument():
    result=compute([{'id':'document-1','network_exclusion':'no_parent'}], 'network', {}, {}, lambda *_:None, contrast_records=None)
    assert result['nodes']==[]


def test_wordscores_group_references_survive_isolated_worker():
    texts=['saude saude hospital escola ensino ensino cuidado','saude escola escola cuidado hospital ensino','ensino escola cuidado economia emprego hospital','economia emprego mercado cuidado ensino mercado','economia mercado mercado emprego renda renda','emprego emprego economia renda mercado mercado']
    records=[{'id':str(index),'text':text,'platform':'first' if index<2 else 'last' if index>3 else 'middle'} for index,text in enumerate(texts)]
    groups=[{'id':'first-group','platform':'first','position':-1},{'id':'last-group','platform':'last','position':1}]
    result=compute(records,'wordscores',{'stopwords':[],'reference_groups':groups},{},lambda *_:None)
    assert result['references']=={'0':-1,'1':-1,'4':1,'5':1}
    assert [group['document_count'] for group in result['reference_groups']]==[2,2]
