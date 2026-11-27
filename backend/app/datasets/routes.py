from fastapi import APIRouter
from app.api.common import *

router = APIRouter()

class CorpusUnits(Corpus):
    unit: Literal['document','author']='document'
    search: str = Field('',max_length=200)

@router.post('/api/corpus/units')
def corpus_units(payload:CorpusUnits,user:User=Depends(current_user),db:Session=Depends(get_db)):
    adapter=DatasetAdapter(dataset_access(db,user,payload.dataset_id))
    return adapter.units(payload.filters,payload.unit,payload.search,payload.page,payload.page_size)

@router.get('/api/datasets')
def datasets(user: User=Depends(current_user),db: Session=Depends(get_db)):
    query=select(DatasetRegistry).where(DatasetRegistry.is_active==True)
    if user.role!='ADMIN': query=query.join(DatasetPermission,DatasetRegistry.id==DatasetPermission.dataset_id).where(DatasetPermission.user_id==user.id)
    return [obj(d) for d in db.scalars(query) if not d.adapter_config.get('archived',False)]


@router.get('/api/datasets/{dataset_id}/metadata')
def metadata(dataset_id: str,user: User=Depends(current_user),db: Session=Depends(get_db)):
    return DatasetAdapter(dataset_access(db,user,dataset_id)).metadata()


@router.post('/api/corpus/preview')
def preview(payload: Corpus,user: User=Depends(current_user),db: Session=Depends(get_db)):
    adapter=DatasetAdapter(dataset_access(db,user,payload.dataset_id))
    total=adapter.count(payload.filters)
    rows=adapter.records(payload.filters,limit=payload.page_size,offset=(payload.page-1)*payload.page_size)
    audit(db,user,'corpus_preview',payload.dataset_id,{'filters':payload.filters,'count':total})
    return {'total':total,'items':rows,'page':payload.page,'page_size':payload.page_size}


@router.get('/api/datasets/{dataset_id}')
def dataset_detail(dataset_id: str,user: User=Depends(current_user),db: Session=Depends(get_db)):
    return obj(dataset_access(db,user,dataset_id))


@router.get('/api/datasets/{dataset_id}/filters')
def dataset_filters(dataset_id: str,user: User=Depends(current_user),db: Session=Depends(get_db)):
    return metadata(dataset_id,user,db)['values']


@router.get('/api/datasets/{dataset_id}/platforms')
def dataset_platforms(dataset_id: str,user: User=Depends(current_user),db: Session=Depends(get_db)):
    return metadata(dataset_id,user,db)['values'].get('platform',[])

@router.get('/api/datasets/{dataset_id}/date-range')
def dataset_date_range(dataset_id: str,user: User=Depends(current_user),db: Session=Depends(get_db)):
    dataset=dataset_access(db,user,dataset_id)
    adapter=DatasetAdapter(dataset)
    if 'created_at' not in adapter.columns:
        return {'min':None,'max':None}
    from sqlalchemy import func,select
    with adapter.engine.connect() as conn:
        result=conn.execute(select(func.min(adapter.columns['created_at']),func.max(adapter.columns['created_at'])).select_from(adapter.table))
        row=result.first()
    if not row or row[0] is None:
        return {'min':None,'max':None}
    return {'min':row[0].isoformat() if row[0] else None,'max':row[1].isoformat() if row[1] else None}

@router.get('/api/datasets/{dataset_id}/summary')
def dataset_summary(dataset_id:str,user:User=Depends(current_user),db:Session=Depends(get_db)):
    from sqlalchemy import func,select
    adapter=DatasetAdapter(dataset_access(db,user,dataset_id))
    columns=adapter.columns
    with adapter.engine.connect() as conn:
        total=conn.scalar(select(func.count()).select_from(adapter.table))
        dates=conn.execute(select(func.min(columns['created_at']),func.max(columns['created_at'])).select_from(adapter.table)).one() if 'created_at' in columns else (None,None)
        platforms=list(conn.scalars(select(columns['platform']).distinct().select_from(adapter.table).where(columns['platform'].is_not(None)).limit(20))) if 'platform' in columns else []
    return {'total':total,'start':dates[0],'end':dates[1],'platforms':platforms,'note':'Período disponível na fonte; o recorte de pesquisa pode ser menor.'}

