from fastapi import APIRouter
from app.api.common import *

router = APIRouter()

@router.get('/api/activity')
def activity(page: int=Query(1,ge=1),user: User=Depends(current_user),db: Session=Depends(get_db)):
    return [obj(a) for a in db.scalars(select(AuditLog).where(AuditLog.user_id==user.id).order_by(AuditLog.created_at.desc()).offset((page-1)*20).limit(20))]


@router.get('/api/dashboard')
def researcher_dashboard(user: User=Depends(current_user),db: Session=Depends(get_db)):
    statuses=dict(db.execute(select(AnalysisRun.status,func.count()).where(AnalysisRun.user_id==user.id).group_by(AnalysisRun.status)).all())
    return {'analyses':sum(statuses.values()),'statuses':statuses}

