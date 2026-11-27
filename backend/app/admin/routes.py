from fastapi import APIRouter
from app.api.common import *
from app.analyses.routes import analyses, cancel
from app.analyses.search import search_analyses
from datetime import date

router = APIRouter()

@router.get('/api/admin/users')
def users(user: User=Depends(admin_user),db: Session=Depends(get_db),page: int=Query(1,ge=1),search: str=''):
    query=select(User).order_by(User.created_at.desc()).offset((page-1)*20).limit(20)
    if search: query=query.where(User.name.icontains(search,autoescape=True)|User.email.icontains(search,autoescape=True))
    return [public_user(u) for u in db.scalars(query)]


@router.post('/api/admin/users',status_code=201)
def create_user(payload: NewUser,user: User=Depends(admin_user),db: Session=Depends(get_db)):
    email=payload.email.strip().lower()
    if '@' not in email: raise HTTPException(422,'E-mail inválido.')
    if db.scalar(select(User).where(User.email==email)): raise HTTPException(409,'E-mail já cadastrado.')
    created=User(email=email,name=payload.name,role=payload.role,password_hash=hash_password(payload.password))
    db.add(created); db.flush(); audit(db,user,'user_created',created.id)
    return public_user(created)


@router.patch('/api/admin/users/{user_id}')
def update_user(user_id: str,payload: UserUpdate,user: User=Depends(admin_user),db: Session=Depends(get_db)):
    target=db.get(User,user_id)
    if not target: raise HTTPException(404,'Usuário não encontrado.')
    if target.id==user.id and (payload.is_active is False or payload.role=='RESEARCHER'): raise HTTPException(422,'Não é possível remover seu próprio acesso administrativo.')
    changes=payload.model_dump(exclude_none=True)
    password=changes.pop('password',None)
    if password: target.password_hash=hash_password(password)
    for key,value in changes.items(): setattr(target,key,value)
    if password or payload.is_active is False: db.execute(delete(UserSession).where(UserSession.user_id==user_id))
    audit(db,user,'user_updated',user_id,{'fields':list(changes)+(['password'] if password else [])})
    return public_user(target)


@router.get('/api/admin/datasets')
def admin_datasets(user: User=Depends(admin_user),db: Session=Depends(get_db)): return [obj(d) for d in db.scalars(select(DatasetRegistry))]


@router.post('/api/admin/datasets/discover')
def discover_datasets(user: User=Depends(admin_user),db: Session=Depends(get_db)):
    discovered=discover()
    for item in discovered:
        existing=db.scalar(select(DatasetRegistry).where(DatasetRegistry.source_schema==item['source_schema'],DatasetRegistry.source_table==item['source_table']))
        if not existing: db.add(DatasetRegistry(display_name=item['source_table'],source_schema=item['source_schema'],source_table=item['source_table'],adapter_config={},is_active=False))
    audit(db,user,'datasets_discovered',details={'count':len(discovered)})
    return discovered


@router.put('/api/admin/datasets/{dataset_id}')
def update_dataset(dataset_id: str,payload: DatasetUpdate,user: User=Depends(admin_user),db: Session=Depends(get_db)):
    dataset=db.get(DatasetRegistry,dataset_id)
    if not dataset: raise HTTPException(404,'Dataset não encontrado.')
    for key,value in payload.model_dump().items(): setattr(dataset,key,value)
    if dataset.is_active: DatasetAdapter(dataset)
    audit(db,user,'dataset_updated',dataset.id,{'fields':list(payload.adapter_config)})
    return obj(dataset)


@router.get('/api/admin/permissions')
def permissions(user: User=Depends(admin_user),db: Session=Depends(get_db)): return [obj(p) for p in db.scalars(select(DatasetPermission))]


@router.post('/api/admin/permissions')
def set_permission(payload: Permission,user: User=Depends(admin_user),db: Session=Depends(get_db)):
    if not db.get(User,payload.user_id) or not db.get(DatasetRegistry,payload.dataset_id): raise HTTPException(404,'Usuário ou dataset não encontrado.')
    existing=db.get(DatasetPermission,(payload.user_id,payload.dataset_id))
    if payload.allowed and not existing: db.add(DatasetPermission(user_id=payload.user_id,dataset_id=payload.dataset_id))
    if not payload.allowed and existing: db.delete(existing)
    audit(db,user,'permission_updated',payload.dataset_id,{'user_id':payload.user_id,'allowed':payload.allowed})
    return {'ok':True}


@router.get('/api/admin/audit')
def logs(page: int=1,user: User=Depends(admin_user),db: Session=Depends(get_db)):
    if page<1: raise HTTPException(422,'Página inválida.')
    return [obj(a) for a in db.scalars(select(AuditLog).order_by(AuditLog.created_at.desc()).offset((page-1)*20).limit(20))]


@router.get('/api/admin/jobs')
def jobs(user: User=Depends(admin_user),db: Session=Depends(get_db),page: int=Query(1,ge=1)): return search_analyses(db,user,page,20)


@router.get('/api/admin/analyses')
def admin_analyses(user: User=Depends(admin_user),db: Session=Depends(get_db),page: int=Query(1,ge=1),search: str=Query('',max_length=200),status: str='',method: str='',start: date|None=None,end: date|None=None,include_total: bool=False): return search_analyses(db,user,page,20,search,status,method,start,end,include_total)


@router.get('/api/admin/dashboard')
def admin_dashboard(user: User=Depends(admin_user),db: Session=Depends(get_db)):
    return {'active_users':db.scalar(select(func.count()).select_from(User).where(User.is_active==True)), 'datasets':db.scalar(select(func.count()).select_from(DatasetRegistry)), 'analyses':db.scalar(select(func.count()).select_from(AnalysisRun)), 'statuses':dict(db.execute(select(AnalysisRun.status,func.count()).group_by(AnalysisRun.status)).all())}


@router.get('/api/admin/system')
def system(user: User=Depends(admin_user),db: Session=Depends(get_db)):
    services={'backend':'ONLINE'}
    try: db.execute(select(1));services['postgresql']='ONLINE'
    except Exception: db.rollback();services['postgresql']='OFFLINE'
    try:
        from redis import Redis
        Redis.from_url(settings.redis_url,socket_connect_timeout=2,socket_timeout=2).ping();services['redis']='ONLINE'
    except Exception: services['redis']='OFFLINE'
    try:
        from app.jobs.tasks import celery_app
        services['workers']='ONLINE' if celery_app.control.inspect(timeout=2).ping() else 'OFFLINE'
    except Exception: services['workers']='OFFLINE'
    return {'services':services,'version':settings.app_version,'source_configured':bool(settings.source_database_url),'sentiment_configured':bool(settings.sentiment_provider and settings.sentiment_model),'ner_configured':bool(settings.ner_provider and settings.ner_model),'bertopic_configured':bool(settings.bertopic_embedding_model),'max_corpus_documents':settings.max_corpus_documents}


@router.get('/api/admin/users/{user_id}')
def user_detail(user_id: str,user: User=Depends(admin_user),db: Session=Depends(get_db)):
    target=db.get(User,user_id)
    if not target: raise HTTPException(404,'Usuário não encontrado.')
    return {**public_user(target),'analyses':dict(db.execute(select(AnalysisRun.status,func.count()).where(AnalysisRun.user_id==user_id).group_by(AnalysisRun.status)).all()),'activity':[obj(a) for a in db.scalars(select(AuditLog).where(AuditLog.user_id==user_id).order_by(AuditLog.created_at.desc()).limit(20))]}


@router.post('/api/admin/users/{user_id}/revoke-sessions')
def revoke_sessions(user_id: str,user: User=Depends(admin_user),db: Session=Depends(get_db)):
    if not db.get(User,user_id): raise HTTPException(404,'Usuário não encontrado.')
    db.execute(delete(UserSession).where(UserSession.user_id==user_id))
    audit(db,user,'sessions_revoked',user_id)
    return {'ok':True}


@router.post('/api/admin/jobs/{analysis_id}/cancel')
def admin_cancel(analysis_id: str,user: User=Depends(admin_user),db: Session=Depends(get_db)):
    return cancel(analysis_id,user,db)


@router.get('/api/admin/users/{user_id}/sessions')
def sessions(user_id: str,user: User=Depends(admin_user),db: Session=Depends(get_db)):
    return [{'expires_at':s.expires_at} for s in db.scalars(select(UserSession).where(UserSession.user_id==user_id,UserSession.expires_at>now()))]


@router.post('/api/admin/users/{user_id}/reset-password')
def issue_reset(user_id: str,user: User=Depends(admin_user),db: Session=Depends(get_db)):
    target=db.get(User,user_id)
    if not target or not target.is_active: raise HTTPException(404,'Usuário ativo não encontrado.')
    token=secrets.token_urlsafe(48)
    db.execute(delete(PasswordReset).where(PasswordReset.user_id==user_id))
    db.add(PasswordReset(token_hash=token_hash(token),user_id=user_id,expires_at=now()+timedelta(minutes=30)))
    audit(db,user,'PASSWORD_RESET_ISSUED',user_id)
    return {'reset_path':'/reset-password?token='+token,'expires_in_minutes':30}

