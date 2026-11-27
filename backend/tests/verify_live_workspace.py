"""End-to-end local verification against PostgreSQL and Celery; no source writes."""
import json,secrets,time,uuid
from datetime import timedelta
from sqlalchemy import select,delete,update
from fastapi.testclient import TestClient
from app.main import app
from app.db.session import SessionLocal
from app.models.entities import User,UserSession,DatasetRegistry,AnalysisRun,AuditLog,ResearchState,ResearchProject,ProjectAnalysis,ChartAnnotation,CorpusChunk,CorpusSnapshot,RunLifecycle,RunTelemetry,now
from app.auth.security import hash_password,token_hash
from app.datasets.adapter import DatasetAdapter

def verify():
    user_id=str(uuid.uuid4());token=secrets.token_urlsafe(48);runs=[];project_id=None
    with SessionLocal() as db:
        dataset=db.scalar(select(DatasetRegistry).where(DatasetRegistry.source_table=='analise_bert_fonte',DatasetRegistry.is_active==True))
        assert dataset is not None,'Configured source missing'
        dataset_id=dataset.id
        adapter=DatasetAdapter(dataset)
        selected=adapter.records({},limit=20,fields=['id'])
        ids=[r['id'] for r in selected]
        assert ids,'Source has no documents'
        db.add(User(id=user_id,name='Verificação técnica temporária',email=f'verify-{user_id}@local.invalid',role='ADMIN',password_hash=hash_password(secrets.token_urlsafe(32))))
        db.add(UserSession(token_hash=token_hash(token),user_id=user_id,expires_at=now()+timedelta(minutes=10)))
        db.add(AuditLog(user_id=user_id,action='VERIFY_RESEARCH_WORKSPACE_START',details={'technical_verification':True,'source_writes':False}));db.commit()
    try:
        with TestClient(app) as web:
            web.cookies.set('radar_session',token)
            def request(method,path,**kwargs):
                r=web.request(method,'/api'+path,**kwargs)
                assert r.status_code<300,f'{method} {path} returned {r.status_code}'
                return r.json()
            readiness=request('GET','/admin/readiness')
            assert request('GET','/admin/operations')['workers_responding']>=1
            assert readiness['source_role_restricted'] and readiness['bertopic_installed'],'Runtime readiness incomplete'
            run=request('POST','/analyses',json={'name':'[Verificação técnica] corpus preservado','dataset_id':dataset_id,'analysis_type':'descriptive','filters':{'id':ids}})
            runs.append(run['id'])
            def wait(identifier):
                for _ in range(120):
                    state=request('GET','/analyses/'+identifier)
                    if state['status'] in ('completed','failed','cancelled'):
                        assert state['status']=='completed',f'Technical analysis ended {state["status"]}'
                        return request('GET','/analyses/'+identifier+'/results')
                    time.sleep(1)
                raise AssertionError('Technical execution timeout')
            result=wait(run['id']);snapshot=result['snapshot']
            assert any('hate_probability' in note and 'não é a taxa de erro' in note for note in result.get('notes',[]))
            assert snapshot['document_count']==len(ids)
            assert request('GET','/analyses/'+run['id'])['execution']['metrics']['processed_documents']==len(ids)
            docs=request('GET','/analyses/'+run['id']+'/documents')
            assert docs['source']=='snapshot' and docs['total']==len(ids)
            clone=request('POST','/analyses/'+run['id']+'/reproduce');runs.append(clone['id'])
            replay=wait(clone['id']);assert replay['snapshot']['id']==snapshot['id']
            assert replay['snapshot']['sha256']==snapshot['sha256'] and replay['counts']==result['counts']
            network=request('POST','/analyses',json={'name':'[Verificação técnica] rede e processo isolado','dataset_id':dataset_id,'analysis_type':'network','filters':{'id':ids}})
            runs.append(network['id']);graph=wait(network['id'])
            assert graph['coverage']['selected_documents']==len(ids)
            assert graph['identity_audit']['total_nodes']==len(graph['nodes'])
            project=request('POST','/projects',json={'name':'[Verificação técnica] projeto'});project_id=project['id']
            request('PUT',f'/projects/{project_id}/analyses/{run["id"]}')
            assert len(request('GET','/projects/'+project_id)['analyses'])==1
            note=request('POST',f'/analyses/{run["id"]}/annotations',json={'chart_id':'temporal','text':'Nota sintética de verificação; não é interpretação científica.'})
            assert request('GET',f'/analyses/{run["id"]}/annotations')[0]['id']==note['id']
            for key in ['draft','preferences','view:'+run['id']]:
                request('PUT','/workspace/state/'+key,json={'value':{'fixture':True}})
                assert request('GET','/workspace/state/'+key)['value']['fixture']
            print(json.dumps({'passed':True,'source_read_only':True,'documents':len(ids),'snapshot_replay_identical':True,'network_isolated_worker':True,'projects_annotations_account_state':True,'bertopic_installed':True}))
    finally:
        with SessionLocal() as db:
            active=list(db.scalars(select(AnalysisRun).where(AnalysisRun.user_id==user_id,AnalysisRun.status.in_(['queued','running']))))
            for run in active:run.status='cancelled';run.completed_at=now()
            db.commit()
            # Keep failed/unfinished technical evidence for diagnosis; remove completed fixtures only.
            completed=list(db.scalars(select(AnalysisRun.id).where(AnalysisRun.user_id==user_id,AnalysisRun.status=='completed')))
            for model in [CorpusChunk,CorpusSnapshot,RunLifecycle,RunTelemetry,ChartAnnotation]:db.execute(delete(model).where(model.analysis_id.in_(completed)))
            if project_id:db.execute(delete(ProjectAnalysis).where(ProjectAnalysis.project_id==project_id));db.execute(delete(ResearchProject).where(ResearchProject.id==project_id,ResearchProject.user_id==user_id))
            db.execute(delete(AnalysisRun).where(AnalysisRun.id.in_(completed),AnalysisRun.user_id==user_id))
            db.execute(delete(ResearchState).where(ResearchState.user_id==user_id))
            db.execute(delete(UserSession).where(UserSession.user_id==user_id))
            db.execute(delete(User).where(User.id==user_id))
            db.add(AuditLog(user_id=user_id,action='VERIFY_RESEARCH_WORKSPACE_END',details={'technical_verification':True,'completed_fixtures_removed':len(completed)}));db.commit()

if __name__=='__main__':
    try:verify()
    except Exception as exc:
        print(json.dumps({'passed':False,'error_type':type(exc).__name__,'detail':str(exc) if isinstance(exc,AssertionError) else 'Verification failed; sensitive details withheld.'}));raise SystemExit(1)
