"""Personal research state and notes. Every resource is scoped to the signed-in user."""
import json
from pydantic import field_validator
from app.api.common import *
from app.models.entities import ResearchState,ResearchProject,ProjectAnalysis,ChartAnnotation,RunLifecycle
from fastapi import APIRouter
router=APIRouter()

class StateInput(Input):
    value:dict=Field(default_factory=dict)

def state_key(key,user,db):
    if key in ('preferences','draft'):return
    if key.startswith('reading:'):
        analysis_access(db,user,key[8:]);return
    if key.startswith('view:'):
        analysis_access(db,user,key[5:]);return
    raise HTTPException(422,'Chave de preferência inválida.')

@router.get('/api/workspace/state/{key}')
def get_state(key:str,user:User=Depends(current_user),db:Session=Depends(get_db)):
    state_key(key,user,db);row=db.get(ResearchState,(user.id,key))
    return {'value':row.value if row else None,'updated_at':row.updated_at if row else None}

@router.put('/api/workspace/state/{key}')
def put_state(key:str,payload:StateInput,user:User=Depends(current_user),db:Session=Depends(get_db)):
    state_key(key,user,db)
    if len(json.dumps(payload.value))>200000:raise HTTPException(422,'Configuração muito extensa.')
    row=db.get(ResearchState,(user.id,key)) or ResearchState(user_id=user.id,key=key)
    row.value=payload.value;db.add(row);db.commit()
    return {'value':row.value,'updated_at':row.updated_at}

@router.delete('/api/workspace/state/{key}')
def clear_state(key:str,user:User=Depends(current_user),db:Session=Depends(get_db)):
    state_key(key,user,db);db.execute(delete(ResearchState).where(ResearchState.user_id==user.id,ResearchState.key==key));db.commit();return {'ok':True}

class TaggedInput(Input):
    tags:list[str]=Field(default_factory=list,max_length=20)
    @field_validator('tags')
    @classmethod
    def validate_tags(cls,value):
        if any(not tag.strip() or len(tag.strip())>40 for tag in value):raise ValueError('Etiquetas devem conter de 1 a 40 caracteres.')
        return list(dict.fromkeys(tag.strip() for tag in value))

class ProjectInput(TaggedInput):
    name:str=Field(min_length=1,max_length=150)
    description:str=Field(default='',max_length=4000)

def project_access(db,user,identifier):
    project=db.get(ResearchProject,identifier)
    if not project or project.user_id!=user.id:raise HTTPException(404,'Projeto não encontrado.')
    return project

@router.get('/api/projects')
def projects(user:User=Depends(current_user),db:Session=Depends(get_db)):
    return [obj(p) for p in db.scalars(select(ResearchProject).where(ResearchProject.user_id==user.id).order_by(ResearchProject.created_at.desc()))]

@router.post('/api/projects',status_code=201)
def create_project(payload:ProjectInput,user:User=Depends(current_user),db:Session=Depends(get_db)):
    if not payload.name.strip():raise HTTPException(422,'Informe o nome do projeto.')
    project=ResearchProject(user_id=user.id,**payload.model_dump());db.add(project);db.flush();audit(db,user,'project_created',project.id);return obj(project)

@router.patch('/api/projects/{identifier}')
def edit_project(identifier:str,payload:ProjectInput,user:User=Depends(current_user),db:Session=Depends(get_db)):
    project=project_access(db,user,identifier)
    if not payload.name.strip():raise HTTPException(422,'Informe o nome do projeto.')
    for key,value in payload.model_dump().items():setattr(project,key,value)
    audit(db,user,'project_edited',identifier);return obj(project)

@router.get('/api/projects/{identifier}')
def project_detail(identifier:str,user:User=Depends(current_user),db:Session=Depends(get_db)):
    project=project_access(db,user,identifier);items=[]
    for link in db.scalars(select(ProjectAnalysis).where(ProjectAnalysis.project_id==identifier)):
        try:run=analysis_access(db,user,link.analysis_id)
        except HTTPException:continue
        items.append({k:v for k,v in obj(run).items() if k!='result'})
    return {**obj(project),'analyses':items}

@router.put('/api/projects/{identifier}/analyses/{analysis_id}')
def link_analysis(identifier:str,analysis_id:str,user:User=Depends(current_user),db:Session=Depends(get_db)):
    project_access(db,user,identifier);analysis_access(db,user,analysis_id)
    if not db.get(ProjectAnalysis,(identifier,analysis_id)):db.add(ProjectAnalysis(project_id=identifier,analysis_id=analysis_id))
    audit(db,user,'analysis_added_to_project',identifier,{'analysis_id':analysis_id});return {'ok':True}

@router.delete('/api/projects/{identifier}/analyses/{analysis_id}')
def unlink_analysis(identifier:str,analysis_id:str,user:User=Depends(current_user),db:Session=Depends(get_db)):
    project_access(db,user,identifier)
    db.execute(delete(ProjectAnalysis).where(ProjectAnalysis.project_id==identifier,ProjectAnalysis.analysis_id==analysis_id));audit(db,user,'analysis_removed_from_project',identifier,{'analysis_id':analysis_id});return {'ok':True}

class AnnotationInput(TaggedInput):
    chart_id:str=Field(min_length=1,max_length=100)
    text:str=Field(min_length=1,max_length=10000)

@router.get('/api/analyses/{analysis_id}/annotations')
def annotations(analysis_id:str,user:User=Depends(current_user),db:Session=Depends(get_db)):
    analysis_access(db,user,analysis_id)
    return [obj(n) for n in db.scalars(select(ChartAnnotation).where(ChartAnnotation.analysis_id==analysis_id,ChartAnnotation.user_id==user.id).order_by(ChartAnnotation.created_at))]

@router.post('/api/analyses/{analysis_id}/annotations',status_code=201)
def annotate(analysis_id:str,payload:AnnotationInput,user:User=Depends(current_user),db:Session=Depends(get_db)):
    analysis_access(db,user,analysis_id)
    if not payload.text.strip():raise HTTPException(422,'Escreva sua anotação.')
    row=ChartAnnotation(user_id=user.id,analysis_id=analysis_id,**payload.model_dump());db.add(row);db.flush();audit(db,user,'chart_annotated',analysis_id,{'annotation_id':row.id});return obj(row)

@router.patch('/api/analyses/{analysis_id}/annotations/{note_id}')
def edit_note(analysis_id:str,note_id:str,payload:AnnotationInput,user:User=Depends(current_user),db:Session=Depends(get_db)):
    analysis_access(db,user,analysis_id);row=db.get(ChartAnnotation,note_id)
    if not row or row.user_id!=user.id or row.analysis_id!=analysis_id:raise HTTPException(404,'Anotação não encontrada.')
    if not payload.text.strip():raise HTTPException(422,'Escreva sua anotação.')
    for key,value in payload.model_dump().items():setattr(row,key,value)
    audit(db,user,'annotation_edited',analysis_id,{'annotation_id':note_id});return obj(row)

@router.delete('/api/analyses/{analysis_id}/annotations/{note_id}')
def remove_note(analysis_id:str,note_id:str,user:User=Depends(current_user),db:Session=Depends(get_db)):
    analysis_access(db,user,analysis_id);row=db.get(ChartAnnotation,note_id)
    if not row or row.user_id!=user.id or row.analysis_id!=analysis_id:raise HTTPException(404,'Anotação não encontrada.')
    db.delete(row);audit(db,user,'annotation_removed',analysis_id,{'annotation_id':note_id});return {'ok':True}

@router.post('/api/analyses/{analysis_id}/retry',status_code=201)
def retry(analysis_id:str,user:User=Depends(current_user),db:Session=Depends(get_db)):
    run=analysis_access(db,user,analysis_id)
    if run.status not in ('failed','cancelled'):raise HTTPException(409,'A execução ainda não foi finalizada.')
    from app.analyses.routes import reproduce
    return reproduce(analysis_id,user,db)

@router.get('/api/admin/readiness')
def readiness(user:User=Depends(admin_user)):
    import importlib.util
    from sqlalchemy import text
    from app.datasets.adapter import source_engine
    with source_engine().connect() as c:
        role=c.execute(text('SELECT rolsuper,rolcreatedb,rolcreaterole FROM pg_roles WHERE rolname=current_user')).mappings().one()
        writeable=c.scalar(text("SELECT count(*) FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog','information_schema') AND (has_table_privilege(current_user, quote_ident(table_schema)||'.'||quote_ident(table_name),'INSERT') OR has_table_privilege(current_user, quote_ident(table_schema)||'.'||quote_ident(table_name),'UPDATE') OR has_table_privilege(current_user, quote_ident(table_schema)||'.'||quote_ident(table_name),'DELETE'))"))
    return {'source_role_restricted':not any(role.values()) and writeable==0,'bertopic_installed':bool(importlib.util.find_spec('bertopic')),'embedding_model':settings.bertopic_embedding_model,'embedding_revision':settings.bertopic_embedding_revision,'max_descriptive_documents':settings.max_descriptive_documents,'max_other_documents':settings.max_corpus_documents}

@router.post('/api/analyses/{analysis_id}/recover',status_code=201)
def recover(analysis_id:str,user:User=Depends(current_user),db:Session=Depends(get_db)):
    from datetime import timedelta,timezone
    from sqlalchemy import update
    run=analysis_access(db,user,analysis_id);life=db.get(RunLifecycle,analysis_id)
    heartbeat=life.heartbeat_at if life else run.started_at or run.created_at
    if heartbeat and heartbeat.tzinfo is None:heartbeat=heartbeat.replace(tzinfo=timezone.utc)
    if run.status not in ('running','queued') or not heartbeat or now()-heartbeat<timedelta(minutes=10):
        raise HTTPException(409,'A execução ainda está ativa ou já foi finalizada. A recuperação exige 10 minutos sem atualização.')
    # Lock the lifecycle so a concurrent heartbeat cannot race this decision.
    if life:
        locked=db.scalar(select(RunLifecycle).where(RunLifecycle.analysis_id==analysis_id).with_for_update().execution_options(populate_existing=True))
        fresh=locked.heartbeat_at
        if fresh.tzinfo is None:fresh=fresh.replace(tzinfo=timezone.utc)
        if now()-fresh<timedelta(minutes=10):raise HTTPException(409,'A execução voltou a responder.')
    changed=db.execute(update(AnalysisRun).where(AnalysisRun.id==analysis_id,AnalysisRun.status.in_(['running','queued'])).values(status='cancelled',completed_at=now()))
    if not changed.rowcount:raise HTTPException(409,'A execução já foi finalizada.')
    audit(db,user,'stalled_analysis_recovered',analysis_id)
    from app.analyses.routes import reproduce
    return reproduce(analysis_id,user,db)
