from types import SimpleNamespace

import pytest
import sqlalchemy as sa

from app.datasets.adapter import DatasetAdapter
from app.datasets.radar_source import election_config_with_nli


@pytest.mark.parametrize('mode', ['new', 'single', 'multiple'])
def test_electoral_hostility_uses_original_identifier(mode):
    engine = sa.create_engine('sqlite://')
    with engine.begin() as db:
        db.exec_driver_sql("ATTACH DATABASE ':memory:' AS public")
        db.exec_driver_sql('CREATE TABLE public.periodo_eleicoes_1_turno_bert '
                           '(bert_row_id INT PRIMARY KEY, original_id INT, source_id INT)')
        db.exec_driver_sql('INSERT INTO public.periodo_eleicoes_1_turno_bert VALUES '
                           '(1, 100, 200), (2, 200, 300), (3, 300, 100)')
        db.exec_driver_sql('CREATE TABLE public.periodo_eleicoes_1_turno_nli '
                           '(source_id INT PRIMARY KEY, layer3_label TEXT)')
        db.exec_driver_sql("INSERT INTO public.periodo_eleicoes_1_turno_nli VALUES (100, 'N1'), (200, 'N4')")
    config = {'fields': {'id': 'bert_row_id'}}
    legacy = {'schema': 'public', 'table': 'periodo_eleicoes_1_turno_nli',
              'source_key': 'source_id', 'target_key': 'source_id',
              'fields': {'layer3': 'layer3_label'}}
    if mode == 'single':
        config['classification_join'] = legacy
    if mode == 'multiple':
        config['classification_joins'] = [legacy]
    fixed = election_config_with_nli(config)
    assert election_config_with_nli(fixed) == fixed
    dataset = SimpleNamespace(source_schema='public', source_table='periodo_eleicoes_1_turno_bert',
                              adapter_config=fixed)
    adapter = DatasetAdapter(dataset, engine=engine)
    assert adapter.count({}) == 3
    assert adapter.records({'layer3': ['N1', 'N4']}) == [
        {'id': 1, 'layer3': 'N1'}, {'id': 2, 'layer3': 'N4'}]
