from app.analyses.lexical import run


def test_lexical_network_keeps_strong_repeated_edges_and_pmi():
    records=[{'text':'alfa beta alfa beta gama'} for _ in range(3)]
    result=run(records,{'min_frequency':1,'max_terms':10,'window':1,'stopwords':[]})
    assert result['edge_display']['minimum_frequency']==2
    assert result['display_edges']
    assert all(edge['weight']>=2 and isinstance(edge['pmi'],float) for edge in result['display_edges'])
