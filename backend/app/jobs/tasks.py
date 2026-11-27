"""Background execution with compare-and-set transitions and safe cancellation."""
from datetime import datetime, timezone
from celery import Celery
from sqlalchemy import update,select
from app.core.config import settings
from app.db.session import SessionLocal
from app.models.entities import AnalysisRun, DatasetRegistry, AuditLog, User, DatasetPermission,RunLifecycle,CorpusSnapshot,RunTelemetry
from app.analyses.engine import run_analysis

celery_app = Celery('radar', broker=settings.redis_url, backend=settings.redis_url)
celery_app.conf.update(task_serializer='json', result_serializer='json', accept_content=['json'], worker_prefetch_multiplier=1, task_track_started=True, task_soft_time_limit=3500, task_time_limit=3600, broker_connection_retry_on_startup=True)

def now(): return datetime.now(timezone.utc)

@celery_app.task(name='radar.execute_analysis', bind=True)
def execute_analysis(self, analysis_id):
    from app.datasets.adapter import DatasetAdapter
    with SessionLocal() as db:
        claimed = db.execute(update(AnalysisRun).where(AnalysisRun.id == analysis_id, AnalysisRun.status == 'queued').values(status='running', started_at=now(), task_id=self.request.id, progress=5))
        db.commit()
        if claimed.rowcount != 1: return {'status': 'not_claimed'}
        run = db.get(AnalysisRun, analysis_id)
        lifecycle=db.get(RunLifecycle,analysis_id)
        if not lifecycle:lifecycle=RunLifecycle(analysis_id=analysis_id);db.add(lifecycle);db.commit()
        import time,shutil
        begun=time.monotonic();phase_begun=begun;last_phase=None
        telemetry=db.get(RunTelemetry,analysis_id) or RunTelemetry(analysis_id=analysis_id,metrics={});db.add(telemetry);db.commit()
        def checkpoint(stage,progress,metrics=None):
            nonlocal phase_begun,last_phase
            status=db.scalar(select(AnalysisRun.status).where(AnalysisRun.id==analysis_id))
            if status!='running':raise InterruptedError('Execution cancelled')
            lifecycle.stage=stage;lifecycle.heartbeat_at=now()
            merged={**telemetry.metrics,**(metrics or {})}
            phase=(metrics or {}).get('phase',stage)
            if phase!=last_phase:
                phase_begun=time.monotonic();last_phase=phase
                if not metrics:merged['processed_documents']=0
            merged['phase']=phase
            elapsed=time.monotonic()-begun;phase_elapsed=time.monotonic()-phase_begun
            merged.update(elapsed_seconds=round(elapsed,1),phase_elapsed_seconds=round(phase_elapsed,1),temporary_free_bytes=shutil.disk_usage('/tmp').free)
            merged['documents_per_second']=round(merged.get('processed_documents',0)/phase_elapsed,1) if phase_elapsed>1 else None
            telemetry.metrics=merged
            db.execute(update(AnalysisRun).where(AnalysisRun.id==analysis_id,AnalysisRun.status=='running').values(progress=progress));db.commit()
        db.add(AuditLog(user_id=run.user_id,action='START_ANALYSIS',resource_id=run.id)); db.commit()
        try:
            dataset = db.get(DatasetRegistry, run.dataset_id)
            if not dataset or not dataset.is_active: raise ValueError('Dataset indisponível.')
            user = db.get(User, run.user_id)
            from app.auth.authorization import is_authorized
            if not user or not user.is_active or not is_authorized(db,user) or (user.role != 'ADMIN' and db.get(DatasetPermission, (run.user_id,run.dataset_id)) is None):
                raise ValueError('Dataset não autorizado para este pesquisador.')
            from app.analyses import snapshots
            identifier=snapshots.snapshot_id(db,run)
            limit=settings.max_descriptive_documents if run.analysis_type=='descriptive' else settings.max_corpus_documents
            query_limit=limit+1 if limit>0 else None
            if not identifier:
                checkpoint('Consultando fonte',8)
                adapter=DatasetAdapter(dataset, anonymize=False) if run.analysis_type=='network' else DatasetAdapter(dataset)
                with adapter.engine.connect().execution_options(isolation_level='REPEATABLE READ') as connection:
                    adapter.connection=connection
                    def source_batches():
                        if run.analysis_type=='network':
                            from app.datasets.hierarchy import resolve_network
                            total=0
                            for batch in adapter.batches(run.filters,query_limit,settings.corpus_batch_size):
                                total+=len(batch)
                                if limit>0 and total>limit:raise ValueError('Corpus acima do limite operacional. Refine o recorte.')
                                yield resolve_network(adapter,run.filters,None,records=batch) if adapter.config.get('network',{}).get('resolver')=='source_hierarchy' else batch
                        else:
                            total=0
                            for batch in adapter.batches(run.filters,query_limit,settings.corpus_batch_size):
                                total+=len(batch)
                                if limit>0 and total>limit:raise ValueError('Corpus acima do limite operacional. Refine o recorte.')
                                yield batch
                    snapshot=snapshots.capture(db,run,source_batches(),checkpoint)
                    identifier=snapshot.analysis_id
            snapshot=db.get(CorpusSnapshot,identifier)
            metadata={'dataset_id':dataset.id,'schema':dataset.source_schema,'table':dataset.source_table,'adapter':dataset.adapter_config,'filters':run.filters,'user_id':run.user_id,'app_version':settings.app_version,'snapshot_id':identifier}
            if run.analysis_type=='descriptive':
                from app.analyses.streaming import describe
                parameters={'period':'month','cross_dimensions':['platform','layer1'],**run.parameters}
                result=describe(snapshots.batches(db,identifier),parameters,checkpoint)
                result['provenance']={'algorithm':'descriptive','parameters':parameters,'document_count':snapshot.document_count,'corpus_sha256':snapshot.sha256,'metadata':metadata,'versions':{'app':settings.app_version,'engine':'streaming-descriptive-v1'}}
            else:
                # Novos tipos (concordance, dictionary, contrast) executam diretamente no worker
                # para evitar problemas de cache de bytecode no subprocess isolado.
                if run.analysis_type in ('concordance','dictionary','contrast'):
                    from app.analyses.engine import run_analysis
                    import app.analyses.engine as engine_mod
                    print(f'DEBUG engine file: {engine_mod.__file__}', flush=True)
                    print(f'DEBUG method: {run.analysis_type}', flush=True)
                    records=[r for batch in snapshots.batches(db,identifier) for r in batch]
                    contrast_records=None
                    if run.analysis_type=='contrast' and run.parameters.get('contrast_filters'):
                        from app.datasets.adapter import DatasetAdapter
                        ds_b = db.get(DatasetRegistry, run.dataset_id)
                        adapter_b = DatasetAdapter(ds_b)
                        with adapter_b.engine.connect() as conn_b:
                            adapter_b.connection=conn_b
                            contrast_records = list(adapter_b.batches(run.parameters['contrast_filters'], settings.max_corpus_documents or 100000))
                            contrast_records = [r for batch in contrast_records for r in batch]
                    result=run_analysis(records, run.analysis_type, run.parameters, metadata, checkpoint, contrast_records=contrast_records)
                    result['snapshot']={'id':identifier,'sha256':snapshot.sha256,'document_count':snapshot.document_count,'captured_at':snapshot.created_at.isoformat()}
                    changed = db.execute(update(AnalysisRun).where(AnalysisRun.id == analysis_id, AnalysisRun.status == 'running').values(status='completed', completed_at=now(), document_count=snapshot.document_count, result=result, progress=100))
                    lifecycle.stage='Concluída';lifecycle.heartbeat_at=now()
                    telemetry.metrics={**telemetry.metrics,'elapsed_seconds':round(time.monotonic()-begun,1),'processed_documents':snapshot.document_count,'phase':'completed'}
                    if changed.rowcount: db.add(AuditLog(user_id=run.user_id,action='COMPLETE_ANALYSIS',resource_id=run.id))
                    db.commit()
                    return {'status': 'completed' if changed.rowcount else 'cancelled'}
                from app.jobs.isolated import compute
                records=(r for batch in snapshots.batches(db,identifier) for r in batch)
                if limit>0 and snapshot.document_count>limit:raise ValueError('Corpus preservado acima do limite deste método.')
                # Para contraste, carrega os records do segundo recorte dentro do job
                contrast_records=None
                if run.analysis_type=='contrast' and run.parameters.get('contrast_filters'):
                    from app.datasets.adapter import DatasetAdapter
                    ds_b = db.get(DatasetRegistry, run.dataset_id)
                    adapter_b = DatasetAdapter(ds_b)
                    with adapter_b.engine.connect() as conn_b:
                        adapter_b.connection=conn_b
                        contrast_records = list(adapter_b.batches(run.parameters['contrast_filters'], settings.max_corpus_documents or 100000))
                        contrast_records = [r for batch in contrast_records for r in batch]
                result=compute(records,run.analysis_type,run.parameters,metadata,checkpoint, contrast_records=contrast_records)
            checkpoint('Salvando resultados',95)
            if 'hate_probability' in dataset.adapter_config.get('classification_join',{}).get('fields',{}):
                result.setdefault('notes',[]).append('A coluna hate_probability fornece a probabilidade de ódio atribuída pelo modelo BERT a cada texto. Ela não é a taxa de erro da classificação; essa taxa exige comparação com rótulos humanos de referência.')
            result['snapshot']={'id':identifier,'sha256':snapshot.sha256,'document_count':snapshot.document_count,'captured_at':snapshot.created_at.isoformat()}
            changed = db.execute(update(AnalysisRun).where(AnalysisRun.id == analysis_id, AnalysisRun.status == 'running').values(status='completed', completed_at=now(), document_count=snapshot.document_count, result=result, progress=100))
            lifecycle.stage='Concluída';lifecycle.heartbeat_at=now()
            telemetry.metrics={**telemetry.metrics,'elapsed_seconds':round(time.monotonic()-begun,1),'processed_documents':snapshot.document_count,'phase':'completed'}
            if changed.rowcount: db.add(AuditLog(user_id=run.user_id,action='COMPLETE_ANALYSIS',resource_id=run.id))
            db.commit()
            return {'status': 'completed' if changed.rowcount else 'cancelled'}
        except InterruptedError:
            db.rollback();return {'status':'cancelled'}
        except Exception as exc:
            db.rollback()
            # Library/source connection exceptions may contain credentials; keep them out of UI/audit.
            safe = str(exc) if type(exc) is ValueError and str(exc).startswith(('O corpus','Dataset','Corpus','Modelo','Configure','Há textos','Este dataset','Runtime','quanteda','Informe','Referência','Posições','Wordfish','Escalonamento','Unidade','Há documentos','Selecione','Período','Limites','Stopwords','Modelagem','Parâmetros','Tamanho','Não há','top_n','Provider','Método')) else 'Não foi possível executar a análise. Verifique a configuração e as dependências do método.'
            if isinstance(exc,MemoryError):safe='Runtime sem memória suficiente para este método e corpus.'
            if isinstance(exc,OSError) and exc.errno==28:safe='Espaço em disco insuficiente para preservar e processar o corpus.'
            if type(exc).__name__=='SoftTimeLimitExceeded':safe='Tempo máximo de execução atingido. O corpus preservado pode ser reutilizado em uma nova execução.'
            db.execute(update(AnalysisRun).where(AnalysisRun.id == analysis_id, AnalysisRun.status == 'running').values(status='failed', completed_at=now(), error=safe))
            db.add(AuditLog(user_id=run.user_id, action='ANALYSIS_FAILED', resource_id=analysis_id, details={'error_type': type(exc).__name__}))
            telemetry.metrics={**telemetry.metrics,'failure_type':type(exc).__name__,'elapsed_seconds':round(time.monotonic()-begun,1)}
            lifecycle.stage='Falha na execução';lifecycle.heartbeat_at=now()
            db.commit()
            return {'status': 'failed'}
