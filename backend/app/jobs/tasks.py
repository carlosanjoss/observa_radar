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
            if run.analysis_type == 'contrast':
                import uuid
                from types import SimpleNamespace
                second_id = str(uuid.uuid5(uuid.NAMESPACE_URL, f'radar:contrast:{identifier or run.id}'))
            query_limit=limit+1 if limit>0 else None
            if not identifier:
                checkpoint('Consultando fonte',8)
                adapter = DatasetAdapter(dataset)
                preserve_links = (dataset.adapter_config.get('network', {}).get('resolver') == 'source_hierarchy'
                                  and adapter.supports_network)
                anonymize = adapter.anonymize and run.analysis_type != 'network'
                if preserve_links or run.analysis_type == 'network':
                    adapter.anonymize = False
                with adapter.engine.connect().execution_options(isolation_level='REPEATABLE READ') as connection:
                    adapter.connection = connection

                    def source_batches(filters):
                        total = 0
                        for batch in adapter.batches(filters, query_limit, settings.corpus_batch_size):
                            total += len(batch)
                            if limit > 0 and total > limit:
                                raise ValueError('Corpus acima do limite operacional. Refine o recorte.')
                            if preserve_links:
                                from app.datasets.hierarchy import resolve_network
                                batch = resolve_network(adapter, filters, None, records=batch)
                                if anonymize:
                                    adapter.anonymize = True
                                    try:
                                        batch = [adapter._anonymize_row(row) for row in batch]
                                    finally:
                                        adapter.anonymize = False
                            yield batch
                    snapshot=snapshots.capture(db,run,source_batches(run.filters),checkpoint)
                    if run.analysis_type == 'contrast':
                        second = snapshots.capture(db, SimpleNamespace(id=second_id), source_batches(run.parameters['contrast_filters']), checkpoint)
                        if not second.document_count:
                            raise ValueError('O corpus do segundo recorte está vazio.')
                    identifier=snapshot.analysis_id
            snapshot=db.get(CorpusSnapshot,identifier)
            metadata={'dataset_id':dataset.id,'schema':dataset.source_schema,'table':dataset.source_table,'adapter':dataset.adapter_config,'filters':run.filters,'user_id':run.user_id,'app_version':settings.app_version,'snapshot_id':identifier}
            from app.analyses.evaluation import BinaryEvaluation

            def tracked_batches(snapshot_identifier, summary, evaluation):
                for batch in snapshots.batches(db, snapshot_identifier):
                    summary['documents'] += len(batch)
                    for row in batch:
                        evaluation.add(row)
                        if 'layer3' in row:
                            summary['mapped'] = True
                            labels = row['layer3']
                            labels = labels if isinstance(labels, list) else [labels]
                            summary['count'] += any(str(label).strip().casefold() == 'abstain' for label in labels)
                    yield batch
            abstentions = {'documents': 0, 'mapped': False, 'count': 0}
            second_abstentions = abstentions.copy()
            evaluation_a, evaluation_b = BinaryEvaluation(), BinaryEvaluation()
            if run.analysis_type=='descriptive':
                from app.analyses.streaming import describe
                parameters={'period':'month','cross_dimensions':['platform','layer1'],**run.parameters, 'date_timezone':dataset.adapter_config.get('date_timezone') or 'America/Sao_Paulo'}
                result=describe(tracked_batches(identifier, abstentions, evaluation_a),parameters,checkpoint)
                result['provenance']={'algorithm':'descriptive','parameters':parameters,'document_count':snapshot.document_count,'corpus_sha256':snapshot.sha256,'metadata':metadata,'versions':{'app':settings.app_version,'engine':'streaming-descriptive-v1'}}
            elif run.analysis_type == 'concordance':
                from app.analyses.occurrences import index_concordance
                result = index_concordance(db, run, tracked_batches(identifier, abstentions, evaluation_a), checkpoint)
                result['provenance'] = {'algorithm':run.analysis_type, 'parameters':run.parameters,
                    'document_count':snapshot.document_count, 'corpus_sha256':snapshot.sha256,
                    'metadata':metadata, 'versions':{'app':settings.app_version, 'engine':'kwic-v2'}}
            else:
                from app.jobs.isolated import compute
                records = (row for batch in tracked_batches(identifier, abstentions, evaluation_a) for row in batch)
                if limit > 0 and snapshot.document_count > limit:
                    raise ValueError('Corpus preservado acima do limite deste método.')
                contrast_records = None
                if run.analysis_type == 'contrast':
                    second = db.get(CorpusSnapshot, second_id)
                    if not second or not second.ready:
                        raise ValueError('Corpus do segundo recorte não foi preservado na execução original. Reconfigure a comparação.')
                    metadata['second_snapshot'] = {'id':second_id, 'sha256':second.sha256,
                        'document_count':second.document_count, 'filters':run.parameters['contrast_filters']}
                    contrast_records = (row for batch in tracked_batches(second_id, second_abstentions, evaluation_b) for row in batch)
                result = compute(records, run.analysis_type, run.parameters, metadata, checkpoint, contrast_records=contrast_records)
            if run.analysis_type in ('dictionary','concordance','contrast'):
                result['coverage'] = {'status':'complete', 'eligible':snapshot.document_count, 'processed':snapshot.document_count}
                if run.analysis_type == 'contrast':
                    result['coverage']['second'] = {'eligible':second.document_count, 'processed':result['docs_b']}
            if abstentions['mapped'] or second_abstentions['mapped']:
                result['layer3_abstentions'] = {key: {field: data[field] for field in ('count', 'documents')}
                    for key, data in (('a', abstentions), ('b', second_abstentions)) if data['mapped']}
            if abstentions['mapped']:
                result.setdefault('notes', []).append(
                    f"Abstenções da Camada 3 no recorte{' A' if run.analysis_type == 'contrast' else ''}: "
                    f"{abstentions['count']:,} de {abstentions['documents']:,} documentos.".replace(',', '.'))
            if second_abstentions['mapped']:
                result.setdefault('notes', []).append(
                    f"Abstenções da Camada 3 no recorte B: {second_abstentions['count']:,} de "
                    f"{second_abstentions['documents']:,} documentos.".replace(',', '.'))
            evaluations = {part: report for part, evaluator in (('a', evaluation_a), ('b', evaluation_b))
                           if (report := evaluator.result()) is not None}
            if evaluations:
                result['classification_evaluation'] = evaluations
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
            safe = str(exc) if type(exc) is ValueError and str(exc).startswith(('O corpus','Dataset','Corpus','Modelo','Configure','Há textos','Este dataset','Runtime','quanteda','Informe','Referência','Posições','Posição de grupo','Cada grupo','Filtro de grupo','Identificador de grupo','Identificadores de grupo','Grupo de referência','Grupos de referência','Wordfish','Escalonamento','Unidade','Há documentos','Selecione','Período','Limites','Stopwords','Modelagem','Parâmetros','Tamanho','Não há','top_n','Provider','Método')) else 'Não foi possível executar a análise. Verifique a configuração e as dependências do método.'
            if isinstance(exc,MemoryError):safe='Runtime sem memória suficiente para este método e corpus.'
            if isinstance(exc,OSError) and exc.errno==28:safe='Espaço em disco insuficiente para preservar e processar o corpus.'
            if type(exc).__name__=='SoftTimeLimitExceeded':safe='Tempo máximo de execução atingido. O corpus preservado pode ser reutilizado em uma nova execução.'
            db.execute(update(AnalysisRun).where(AnalysisRun.id == analysis_id, AnalysisRun.status == 'running').values(status='failed', completed_at=now(), error=safe))
            db.add(AuditLog(user_id=run.user_id, action='ANALYSIS_FAILED', resource_id=analysis_id, details={'error_type': type(exc).__name__}))
            telemetry.metrics={**telemetry.metrics,'failure_type':type(exc).__name__,'elapsed_seconds':round(time.monotonic()-begun,1)}
            lifecycle.stage='Falha na execução';lifecycle.heartbeat_at=now()
            db.commit()
            return {'status': 'failed'}
