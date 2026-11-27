import json
from sqlalchemy import select,func
from app.models.entities import AnalysisRun
from app.db.session import SessionLocal
with SessionLocal() as db:
    count=db.scalar(select(func.count()).select_from(AnalysisRun).where(AnalysisRun.status.in_(['queued','running'])))
    print(json.dumps({'active_jobs':count}))
