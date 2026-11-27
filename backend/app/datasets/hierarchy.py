"""Resolve actual source parent records, never confuse content IDs with actor IDs."""
import json
from sqlalchemy import Table,MetaData,select,text

IDENTITY_FIELDS=['id','platform','author','kind','native_source_id','external_id','parent_external_id','post_external_id','parent_id']

def chunks(values,size=5000):
    values=list(values)
    for i in range(0,len(values),size):yield values[i:i+size]

def actor(row,native):
    platform=row.get('platform')
    if not platform:return None
    author_id=native.get((str(row.get('kind')),str(row.get('native_source_id')),str(platform),str(row.get('external_id'))))
    name=str(row.get('author') or '').strip()
    if author_id:
        basis='author_id';value=author_id
    elif name and name.casefold() not in {'[deleted]','[removed]','deleted','unknown','anonymous','anônimo'}:
        basis='author';value=name
    else:return None
    return {'id':json.dumps([str(platform),basis,value],ensure_ascii=False,separators=(',',':')),'label':name or value,'platform':str(platform),'identity_basis':basis}

def resolve_records(records,parents,native):
    """One output per corpus document; exclusions remain explicit for coverage."""
    output=[]
    for row in records:
        result=dict(row)
        parent_id=row.get('parent_id')
        parent=parents.get(str(parent_id)) if parent_id is not None else None
        reason=None
        if parent_id is None:reason='no_parent'
        elif parent is None:reason='parent_not_found'
        elif str(parent.get('id'))==str(row['id']):reason='self_parent'
        elif parent.get('platform')!=row.get('platform'):reason='cross_platform_parent'
        elif row.get('parent_external_id') and str(row['parent_external_id'])!=str(parent.get('external_id')):reason='conflicting_parent_reference'
        else:
            origin=actor(row,native);target=actor(parent,native)
            if not origin or not target:reason='missing_actor'
            else:
                result.update(source_id=origin['id'],target_id=target['id'],source_actor=origin,target_actor=target,
                    target_document_id=str(parent['id']),interaction_type='reply' if parent.get('kind')=='comment' else 'comment_on_post')
        result['network_exclusion']=reason
        output.append(result)
    return output

def _load_parents_raw(adapter, parent_ids):
    """Carrega registros-pai diretamente do banco, sem anonimização, para
    preservar os IDs reais usados como chave no dicionário parents."""
    if not parent_ids:return {}
    parents={}
    # Descobre a coluna de ID mapeada no adapter
    id_column=None
    for key,column in adapter.columns.items():
        if key=='id':
            id_column=column
            break
    if id_column is None:return {}
    table_name=adapter.table.name
    schema=adapter.table.schema
    with adapter.engine.connect() as connection:
        for group in chunks(parent_ids):
            placeholders=','.join(f':p{i}' for i in range(len(group)))
            params={f'p{i}':v for i,v in enumerate(group)}
            sql=text(f'SELECT * FROM {schema}.{table_name} WHERE {id_column.name} IN ({placeholders})')
            for row in connection.execute(sql,params).mappings():
                row_dict=dict(row)
                row_dict['id']=str(row[id_column.name])
                parents[str(row[id_column.name])]=row_dict
    return parents

def resolve_network(adapter,filters,limit,records=None):
    if records is None:records=adapter.records(filters,limit=limit)
    parent_ids={r['parent_id'] for r in records if r.get('parent_id') is not None}
    parents=_load_parents_raw(adapter, parent_ids)
    native={}
    config=adapter.config['network']
    for kind,table_name in [('post',config.get('posts_table','posts')),('comment',config.get('comments_table','comments'))]:
        table=Table(table_name,MetaData(),schema=config.get('schema',adapter.table.schema),autoload_with=adapter.engine)
        required={'id','platform','external_id','author_id'}
        if not required<=set(table.c.keys()):raise ValueError('Dataset sem colunas de identidade nativa suficientes.')
        ids={r['native_source_id'] for r in [*records,*parents.values()] if r.get('kind')==kind and r.get('native_source_id') is not None}
        with adapter.read_connection() as connection:
            for group in chunks(ids):
                for r in connection.execute(select(table.c.id,table.c.platform,table.c.external_id,table.c.author_id).where(table.c.id.in_(group))).mappings():
                    if r['author_id'] is not None and str(r['author_id']).strip():native[(kind,str(r['id']),str(r['platform']),str(r['external_id']))]=str(r['author_id'])
    return resolve_records(records,parents,native)
