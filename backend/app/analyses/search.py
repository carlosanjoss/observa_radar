"""Search the application history, before pagination and within ownership scope."""
from datetime import date, datetime, time, timedelta, timezone
from fastapi import HTTPException
from sqlalchemy import select, func, or_
from sqlalchemy.orm import defer
from app.models.entities import AnalysisRun

METHOD_NAMES = {'descriptive':'Análise descritiva', 'lexical':'Exploração lexical',
    'lda':'Tópicos LDA', 'bertopic':'Tópicos BERTopic', 'wordscores':'Wordscores',
    'wordfish':'Wordfish', 'network':'Rede de interação social',
    'concordance':'Concordância e colocações', 'dictionary':'Dicionários temáticos',
    'contrast':'Comparação de recortes'}

def search_analyses(db, user, page=1, page_size=20, search='', status='', method='', start=None, end=None, include_total=False):
    if start and end and start > end:
        raise HTTPException(422, 'A data inicial deve preceder a final.')
    query = select(AnalysisRun).options(defer(AnalysisRun.result))
    if user.role != 'ADMIN':
        query = query.where(AnalysisRun.user_id == user.id)
    if search.strip():
        term = search.strip()
        matched = [key for key, label in METHOD_NAMES.items() if term.casefold() in label.casefold()]
        query = query.where(or_(AnalysisRun.name.icontains(term, autoescape=True),
            AnalysisRun.analysis_type.icontains(term, autoescape=True), AnalysisRun.analysis_type.in_(matched)))
    if status: query = query.where(AnalysisRun.status == status)
    if method: query = query.where(AnalysisRun.analysis_type == method)
    if start: query = query.where(AnalysisRun.created_at >= datetime.combine(start, time.min, timezone.utc))
    if end: query = query.where(AnalysisRun.created_at < datetime.combine(end + timedelta(days=1), time.min, timezone.utc))
    total = db.scalar(select(func.count()).select_from(query.subquery())) if include_total else None
    rows = db.scalars(query.order_by(AnalysisRun.created_at.desc(), AnalysisRun.id).offset((page-1)*page_size).limit(page_size))
    items = [{c.name:getattr(a,c.name) for c in a.__table__.columns if c.name not in ('result', 'submission_key')} for a in rows]
    from .units import public_parameters
    for item in items:
        if item['analysis_type'] in ('wordscores','wordfish'):
            item['parameters'] = public_parameters(item['parameters'])
    return {'items':items,'total':total,'page':page,'page_size':page_size} if include_total else items
