import json,shutil,time
from pathlib import Path
from fastapi import APIRouter
from sqlalchemy import text
from app.api.common import *
from app.models.entities import RunTelemetry,RunLifecycle
router=APIRouter()

@router.get('/api/admin/operations')
def operations(user:User=Depends(admin_user),db:Session=Depends(get_db)):
    from app.jobs.tasks import celery_app
    disk=shutil.disk_usage('/tmp');backup={'ok':False,'state':'Ainda não verificado'}
    try:backup=json.loads(Path('/backups/status.json').read_text())
    except (OSError,ValueError):pass
    if backup.get('next_run_epoch'):backup['overdue']=time.time()>backup['next_run_epoch']+3600
    try:workers=celery_app.control.inspect(timeout=1).ping() or {}
    except Exception:workers={}
    size=None;snapshot_bytes=None
    if db.bind.dialect.name=='postgresql':
        size=db.scalar(text('SELECT pg_database_size(current_database())'))
        snapshot_bytes=db.scalar(text("SELECT pg_total_relation_size('radar_app.corpus_chunks')"))
    jobs=[]
    for run in db.scalars(select(AnalysisRun).where(AnalysisRun.status.in_(['queued','running'])).order_by(AnalysisRun.created_at).limit(50)):
        telemetry=db.get(RunTelemetry,run.id);life=db.get(RunLifecycle,run.id)
        jobs.append({'id':run.id,'name':run.name,'status':run.status,'stage':life.stage if life else 'Na fila','heartbeat_at':life.heartbeat_at if life else None,'metrics':telemetry.metrics if telemetry else {}})
    return {'workers_responding':len(workers),'database_bytes':size,'snapshot_storage_bytes':snapshot_bytes,'temporary_disk_free_bytes':disk.free,'temporary_disk_total_bytes':disk.total,'backup':backup,'jobs':jobs,'limits_note':'Corpus sem corte de documentos. Um cálculo por worker reduz competição de memória; estruturas finais dos modelos ainda precisam caber em memória.'}
