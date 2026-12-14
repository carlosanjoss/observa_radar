"""Confirmed source contract. Registration writes only to radar_app."""
from sqlalchemy import inspect,select
from app.datasets.adapter import DatasetAdapter,source_engine
from app.models.entities import DatasetRegistry,AuditLog,User
from app.db.session import SessionLocal

CONFIG={
    'fields':{'id':'id','text':'text_raw','text_normalized':'text_normalized','platform':'platform','created_at':'published_at','author':'author','url':'url','kind':'kind','native_source_id':'source_id','external_id':'external_id','post_external_id':'post_external_id','parent_external_id':'parent_external_id'},
    'classification_join':{'schema':'public','table':'analise_bert_full','source_key':'id','target_key':'original_id','fields':{'layer1':'binary_label','layer2':'multilabel_labels','hate_probability':'hate_probability','parent_id':'parent_id','root_post_id':'root_post_id','hierarchy_depth':'hierarchy_depth'}},
    'network':{'resolver':'source_hierarchy','schema':'public','posts_table':'posts','comments_table':'comments'},
    'study_periods':[{'id':'eleitoral_2026','label':'Período eleitoral de 2026','start_date':'2026-09-30','end_date':'2026-10-31'}],
}

ELECTION_PERIOD={'id':'eleitoral_2026','label':'Período eleitoral de 2026','start_date':'2026-09-30','end_date':'2026-10-31'}
ELECTION_FIELDS={'id':'bert_row_id','text':'text_normalized','text_normalized':'text_normalized','platform':'platform','created_at':'published_at','author':'author','url':'url','kind':'kind','native_source_id':'source_id','external_id':'external_id','post_external_id':'post_external_id','parent_external_id':'parent_external_id','layer1':'binary_label','layer2':'multilabel_labels','hate_probability':'hate_probability'}

def election_config_with_nli(config):
    # The NLI pipeline stores BERT.original_id in NLI.source_id.
    config = dict(config)
    multiple = config.get('classification_joins') is not None
    joins = list(config['classification_joins']) if multiple else (
        [config['classification_join']] if config.get('classification_join') else [])
    for index, join in enumerate(joins):
        if (join.get('schema', 'public') == 'public'
                and join['table'] == 'periodo_eleicoes_1_turno_nli'
                and join['target_key'] == 'source_id'):
            joins[index] = dict(join, source_key='original_id')
            break
    else:
        if 'layer3' in config['fields'] or any('layer3' in j['fields'] for j in joins):
            return config
        joins.append({'schema': 'public', 'table': 'periodo_eleicoes_1_turno_nli',
                      'source_key': 'original_id', 'target_key': 'source_id',
                      'fields': {'layer3': 'layer3_label'}})
    if multiple or len(joins) > 1:
        config['classification_joins'] = joins
        config.pop('classification_join', None)
    else:
        config['classification_join'] = joins[0]
    return config

def register(db,user_id=None):
    inspector=inspect(source_engine())
    fks=inspector.get_foreign_keys('analise_bert_full','public')
    if not any(f['constrained_columns']==['original_id'] and f['referred_table']=='analise_bert_fonte' and f['referred_columns']==['id'] for f in fks):raise ValueError('A chave da classificação para a fonte não foi confirmada.')
    dataset=db.scalar(select(DatasetRegistry).where(DatasetRegistry.source_schema=='public',DatasetRegistry.source_table=='analise_bert_fonte'))
    if not dataset:
        dataset=DatasetRegistry(source_schema='public',source_table='analise_bert_fonte');db.add(dataset)
    dataset.display_name='Radar — fonte completa (analise_bert_fonte)'
    dataset.adapter_config=CONFIG;dataset.is_active=True
    adapter=DatasetAdapter(dataset)
    assert adapter.supports_network
    election=db.scalar(select(DatasetRegistry).where(DatasetRegistry.source_schema=='public',DatasetRegistry.source_table=='periodo_eleicoes_1_turno_bert'))
    if not election:
        election=DatasetRegistry(source_schema='public',source_table='periodo_eleicoes_1_turno_bert');db.add(election)
    election_config=dict(election.adapter_config or {})
    election_config['fields']={**ELECTION_FIELDS,**election_config.get('fields',{}),'hate_probability':'hate_probability'}
    election_config.pop('archived',None)
    election_config['study_periods']=[ELECTION_PERIOD]
    election_config['default_filters']={'start_date':ELECTION_PERIOD['start_date'],'end_date':ELECTION_PERIOD['end_date']}
    election_config['date_timezone']='America/Sao_Paulo'
    if inspector.has_table('periodo_eleicoes_1_turno_nli', schema='public'):
        election_config = election_config_with_nli(election_config)
    election.display_name='Eleições 2026'
    election.adapter_config=election_config
    election.is_active=True
    DatasetAdapter(election)
    db.flush()
    db.add(AuditLog(user_id=user_id,action='REGISTER_CONFIRMED_SOURCE',resource_id=dataset.id,details={'source_table':'analise_bert_fonte','classification_table':'analise_bert_full','election_table':'periodo_eleicoes_1_turno_bert','source_unchanged':True}))
    db.commit()
    return dataset

if __name__=='__main__':
    with SessionLocal() as db:
        user=db.scalar(select(User).where(User.role=='ADMIN').order_by(User.created_at))
        dataset=register(db,user.id if user else None)
        print('Fonte registrada:',dataset.source_schema+'.'+dataset.source_table)
        print('Base eleitoral disponível: public.periodo_eleicoes_1_turno_bert.')
        print('Classificações existentes: analise_bert_full, junção única original_id → id.')
        print('Nenhuma tabela científica alterada; histórico anterior preservado.')
