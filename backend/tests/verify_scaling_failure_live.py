"""Retain a negative regression run and annotate the discovered invalid result."""
import json,secrets,time,logging
from pathlib import Path
from datetime import timedelta
from sqlalchemy import select,delete
from fastapi.testclient import TestClient
from app.main import app
from app.db.session import SessionLocal
from app.models.entities import User,UserSession,AnalysisRun,ProjectAnalysis,now
from app.auth.security import token_hash
path=Path('/tmp/radar-evaluation-suite.json');report=json.loads(path.read_text())
original=next(r for r in report['runs'] if r['method']=='wordfish')
token=secrets.token_urlsafe(48)
with SessionLocal() as db:
    user=db.scalar(select(User).where(User.email=='admin@admin.com.br',User.is_active==True))
    db.add(UserSession(token_hash=token_hash(token),user_id=user.id,expires_at=now()+timedelta(minutes=10)));db.commit()
logging.getLogger('httpx').setLevel(logging.WARNING);logging.getLogger('radar.requests').setLevel(logging.WARNING)
try:
    with TestClient(app) as web:
        web.cookies.set('radar_session',token)
        def request(method,url,**kw):
            response=web.request(method,'/api'+url,**kw);assert response.status_code<300;return response.json()
        notes=request('GET',f'/analyses/{original["id"]}/annotations')
        if not any(n['text'].startswith('FALHA DETECTADA') for n in notes):request('POST',f'/analyses/{original["id"]}/annotations',json={'chart_id':'positions','text':'FALHA DETECTADA NA AVALIAÇÃO: esta execução retornou 80 posições nulas, embora tenha sido marcada como concluída. Resultado inválido para interpretação. Validação corrigida para rejeitar posições ausentes/não finitas; a reprodução documenta a rejeição esperada. O resultado original foi preservado como evidência.','tags':['falha detectada','resultado inválido']})
        with SessionLocal() as db:
            existing=db.scalar(select(AnalysisRun.id).join(ProjectAnalysis,ProjectAnalysis.analysis_id==AnalysisRun.id).where(ProjectAnalysis.project_id==report['project_id'],AnalysisRun.name==original['name']+' (reprodução)'))
        clone=request('GET','/analyses/'+existing) if existing else request('POST',f'/analyses/{original["id"]}/reproduce')
        request('PUT',f'/projects/{report["project_id"]}/analyses/{clone["id"]}')
        entry={'id':clone['id'],'name':clone['name'],'method':'wordfish','documents':clone['document_count'],'status':clone['status'],'expected_status':'failed'}
        report['runs'].append(entry);path.write_text(json.dumps(report,ensure_ascii=False,indent=2))
        for _ in range(120):
            state=request('GET','/analyses/'+clone['id'])
            if state['status'] in ('failed','completed','cancelled'):break
            time.sleep(2)
        passed=state['status']=='failed' and 'posições finitas' in (state.get('error') or '')
        entry.update(status=state['status'],error=state.get('error'),seconds=state.get('duration'))
        report['checks'].append({'analysis_id':clone['id'],'check':'nonfinite_scaling_rejected_after_fix','passed':passed})
        report['finding']='Wordfish original: 80 posições nulas indevidamente marcadas como sucesso. Guard de finitude e completude corrigido; reprodução deve falhar explicitamente. Evidência original preservada com anotação.'
        path.write_text(json.dumps(report,ensure_ascii=False,indent=2))
        print(json.dumps({'negative_regression_passed':passed,'status':state['status'],'id':clone['id']}))
        assert passed
finally:
    with SessionLocal() as db:db.execute(delete(UserSession).where(UserSession.token_hash==token_hash(token)));db.commit()
