import pytest
from datetime import datetime,timezone
from sqlalchemy import create_engine,MetaData,Table,Column,Integer,String,DateTime,insert
from app.datasets.adapter import DatasetAdapter,date_boundary
from app.datasets.hierarchy import resolve_records
from app.models.entities import DatasetRegistry
from app.analyses.network import run

def row(id,parent=None,platform='test',author='person',external=None,expected=None,kind='comment'):
    return dict(id=id,parent_id=parent,platform=platform,author=author,external_id=external or str(id),parent_external_id=expected,post_external_id=None,kind=kind,native_source_id=id)

def test_parent_outside_corpus_and_platform_scoped_actor():
    records=[row(2,1,author='child',expected='1'),row(3,1,author='child',expected='1')]
    parents={'1':row(1,author='parent',kind='post')}
    native={('comment','2','test','2'):'actor-child',('comment','3','test','3'):'actor-child',('post','1','test','1'):'actor-parent'}
    resolved=resolve_records(records,parents,native);result=run(resolved,{})
    assert result['interaction_count']==2 and len(result['nodes'])==2
    assert result['edges'][0]['weight']==2
    assert result['coverage']['interactions_with_parent_outside_corpus']==2
    assert result['coverage']['actor_identity_basis']=={'author_id':2}

def test_conflicts_missing_and_unresolved_are_excluded():
    records=[row(2,1,expected='different'),row(3,99),row(4,1,author='[deleted]',expected='1'),row(5),row(6,1,platform='other')]
    result=run(resolve_records(records,{'1':row(1,kind='post')},{}),{})
    assert result['edges']==[]
    assert result['coverage']['excluded_documents']==5
    assert result['coverage']['exclusions']=={'conflicting_parent_reference':1,'parent_not_found':1,'missing_actor':1,'no_parent':1,'cross_platform_parent':1}

def test_same_author_name_different_platforms_stays_separate():
    records=[row(2,1,'a','name',expected='1'),row(4,3,'b','name',expected='3')]
    parents={'1':row(1,platform='a',author='parent'),'3':row(3,platform='b',author='parent')}
    result=run(resolve_records(records,parents,{}),{})
    assert len(result['nodes'])==4

def test_classification_join_preserves_source_and_filters_without_duplicates():
    engine=create_engine('sqlite://');meta=MetaData()
    source=Table('source',meta,Column('id',Integer,primary_key=True),Column('body',String))
    labels=Table('labels',meta,Column('id',Integer,primary_key=True),Column('original_id',Integer,unique=True),Column('category',String))
    meta.create_all(engine)
    with engine.begin() as c:
        c.execute(insert(source),[{'id':1,'body':'source text'},{'id':2,'body':'unclassified'},{'id':3,'body':'other source text'}])
        c.execute(insert(labels),[{'id':11,'original_id':1,'category':'A'},{'id':12,'original_id':3,'category':'B'}])
    config={'fields':{'id':'id','text':'body'},'classification_join':{'schema':None,'table':'labels','source_key':'id','target_key':'original_id','fields':{'layer2':'category'}}}
    adapter=DatasetAdapter(DatasetRegistry(source_schema='',source_table='source',adapter_config=config),engine)
    assert adapter.count({})==3
    assert adapter.count({'layer2':['A','B']})==2
    assert adapter.records({'id':1})[0]['text']=='source text'
    assert adapter.records({'id':2})[0]['layer2'] is None

def test_join_requires_unique_classification_key():
    engine=create_engine('sqlite://');meta=MetaData()
    Table('source',meta,Column('id',Integer,primary_key=True))
    Table('labels',meta,Column('original_id',Integer),Column('category',String));meta.create_all(engine)
    config={'fields':{'id':'id'},'classification_join':{'table':'labels','source_key':'id','target_key':'original_id','fields':{'layer2':'category'}}}
    with pytest.raises(ValueError,match='chave única'):DatasetAdapter(DatasetRegistry(source_schema='',source_table='source',adapter_config=config),engine)

def test_excluding_political_category_removes_it_from_analysis_corpus():
    engine=create_engine('sqlite://');meta=MetaData()
    source=Table('source',meta,Column('id',Integer,primary_key=True),Column('body',String))
    labels=Table('labels',meta,Column('original_id',Integer,unique=True),Column('category',String))
    meta.create_all(engine)
    with engine.begin() as connection:
        connection.execute(insert(source),[{'id':1,'body':'political text'},{'id':2,'body':'racism text'},{'id':3,'body':'sexism text'}])
        connection.execute(insert(labels),[{'original_id':1,'category':'political'},{'original_id':2,'category':'racism'},{'original_id':3,'category':'sexism'}])
    config={'fields':{'id':'id','text':'body'},'classification_join':{'table':'labels','source_key':'id','target_key':'original_id','fields':{'layer2':'category'}}}
    adapter=DatasetAdapter(DatasetRegistry(source_schema='',source_table='source',adapter_config=config),engine)
    selected=adapter.records({'layer2':['racism','sexism']})
    assert {row['id'] for row in selected}=={2,3}
    assert all(row['layer2']!='political' for row in selected)


def test_electoral_period_includes_both_full_boundary_days():
    engine=create_engine('sqlite://');meta=MetaData()
    source=Table('source',meta,Column('id',Integer,primary_key=True),Column('published_at',DateTime))
    meta.create_all(engine)
    with engine.begin() as connection:
        connection.execute(insert(source),[
            {'id':1,'published_at':datetime(2026,9,29,23,59,59)},
            {'id':2,'published_at':datetime(2026,9,30,0,0,0)},
            {'id':3,'published_at':datetime(2026,10,31,23,59,59)},
            {'id':4,'published_at':datetime(2026,11,1,0,0,0)},
            {'id':5,'published_at':None},
        ])
    adapter=DatasetAdapter(DatasetRegistry(source_schema='',source_table='source',adapter_config={'fields':{'id':'id','created_at':'published_at'}}),engine)
    assert {row['id'] for row in adapter.records({'start_date':'2026-09-30','end_date':'2026-10-31'})}=={2,3}


def test_electoral_period_boundaries_use_sao_paulo_calendar():
    assert date_boundary('2026-09-30',timezone='America/Sao_Paulo').astimezone(timezone.utc)==datetime(2026,9,30,3,tzinfo=timezone.utc)
    assert date_boundary('2026-10-31',end=True,timezone='America/Sao_Paulo').astimezone(timezone.utc)==datetime(2026,11,1,3,tzinfo=timezone.utc)
