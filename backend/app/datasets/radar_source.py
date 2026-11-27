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
    # Preserve historical analyses and their original mappings; hide the retired
    # dataset only from the picker for new work. Never change its source in place.
    for previous in db.scalars(select(DatasetRegistry).where(DatasetRegistry.source_schema=='public',DatasetRegistry.source_table=='periodo_eleicoes_1_turno_bert')):
        config=dict(previous.adapter_config)
        if 'fields' not in config:config={'fields':config}
        config['archived']=True
        previous.adapter_config=config
    db.flush()
    db.add(AuditLog(user_id=user_id,action='REGISTER_CONFIRMED_SOURCE',resource_id=dataset.id,details={'source_table':'analise_bert_fonte','classification_table':'analise_bert_full','source_unchanged':True}))
    db.commit()
    return dataset

if __name__=='__main__':
    with SessionLocal() as db:
        user=db.scalar(select(User).where(User.role=='ADMIN').order_by(User.created_at))
        dataset=register(db,user.id if user else None)
        print('Fonte registrada:',dataset.source_schema+'.'+dataset.source_table)
        print('Classificações existentes: analise_bert_full, junção única original_id → id.')
        print('Nenhuma tabela científica alterada; histórico anterior preservado.')
