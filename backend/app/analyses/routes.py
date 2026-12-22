from fastapi import APIRouter
from app.api.common import *
from datetime import date
import hashlib
from sqlalchemy.exc import IntegrityError
from app.analyses.search import search_analyses
from app.analyses.quality import result_quality

router = APIRouter()


def enqueue_analysis(db, analysis):
    from sqlalchemy import update
    from app.jobs.tasks import execute_analysis

    try:
        task = execute_analysis.delay(analysis.id)
    except Exception:
        changes = {
            'status': 'failed', 'completed_at': now(),
            'error': 'Fila de processamento indisponível. Reconfigure a análise após restabelecer o serviço.',
        }
    else:
        changes = {'task_id': task.id}
    db.execute(update(AnalysisRun).where(
        AnalysisRun.id == analysis.id, AnalysisRun.status == 'queued',
    ).values(**changes))
    db.commit()
    db.refresh(analysis)

def presented_result(analysis:AnalysisRun):
    result=dict(analysis.result or {})
    if analysis.analysis_type == 'network':
        from app.analyses.units import public_network
        result = public_network(result)
    if analysis.analysis_type in {'dictionary','contrast','concordance'} and 'coverage' not in result:
        result['coverage'] = {'status':'legacy_unverified', 'processed':analysis.document_count,
            'note':'Execução anterior à conferência de cobertura. A contagem registrada pode corresponder somente aos primeiros documentos. Reconfigure para calcular o recorte integral.'}
    if analysis.analysis_type in {'wordfish','wordscores'}:
        from app.analyses.units import public_result
        result = public_result(result)
    if analysis.analysis_type == 'concordance' and 'examples' in result:
        from app.analyses.units import public_occurrence
        result['examples'] = [public_occurrence(row) for row in result['examples']]
    if analysis.analysis_type=='descriptive':
        result['counts']={key:value for key,value in result.get('counts',{}).items() if key!='author'}
        if 'author' in result.get('cross_dimensions',[]):
            result['contingency']=[]
            result['cross_dimensions']=[]
            result['notes']=[*result.get('notes',[]),'Cruzamento legado por autor omitido da apresentação; a execução original permanece preservada.']
    return result

def named_result(db, run):
    data = presented_result(run)
    if not data.get('topics'):
        return data
    latest = {v.topic_id:v for v in db.scalars(select(TopicValidation).where(
        TopicValidation.analysis_id==run.id).order_by(TopicValidation.created_at))}
    def named(topic):
        topic = dict(topic,id=topic.get('id',topic.get('topic_id')))
        v = latest.get(str(topic['id']))
        words = ', '.join(t['term'] for t in topic.get('terms',[])[:3])
        title = 'Sem tópico' if str(topic['id'])=='-1' else f"Tópico {int(topic['id'])+1}" + (f" · {words}" if words else "") if str(topic['id']).isdigit() else topic.get('algorithmic_topic',words)
        return {**topic,'topic_name':v.human_label if v else title,
                'interpretation':v.human_interpretation if v else ''}
    data['topics'] = [named(t) for t in data['topics']]
    names = {str(t['id']):t['topic_name'] for t in data['topics']}
    data['topic_crossings'] = {k:[dict(row,topic_name=names.get(str(row['topic_id']))) for row in rows]
                               for k,rows in data.get('topic_crossings',{}).items()}
    return data


@router.get('/api/studies/{analysis_id}')
def study(analysis_id:str,user:User=Depends(current_user),db:Session=Depends(get_db)):
    from app.analyses.snapshots import snapshot_id
    from app.models.entities import CorpusSnapshot
    from app.analyses.units import public_parameters
    seed=analysis_access(db,user,analysis_id)
    root=seed;seen=set()
    while root.source_analysis_id and root.id not in seen:
        seen.add(root.id);root=analysis_access(db,user,root.source_analysis_id)
    identifier=snapshot_id(db,root)
    if not identifier:raise HTTPException(409,'Este estudo não possui versão preservada do corpus.')
    rows=[];queue=[root.id];visited=set()
    while queue:
        current=queue.pop(0)
        if current in visited:continue
        visited.add(current);run=analysis_access(db,user,current)
        if snapshot_id(db,run)==identifier and run.filters==root.filters:
            rows.append(run)
            queue.extend(db.scalars(select(AnalysisRun.id).where(AnalysisRun.source_analysis_id==current)).all())
    snapshot=db.get(CorpusSnapshot,identifier)
    return {'id':root.id,'dataset_id':root.dataset_id,'filters':root.filters,'snapshot':{'id':identifier,'sha256':snapshot.sha256,'document_count':snapshot.document_count,'captured_at':snapshot.created_at},'analyses':[{'id':r.id,'name':r.name,'analysis_type':r.analysis_type,'status':r.status,'created_at':r.created_at,'parameters':public_parameters(r.parameters) if r.analysis_type in ('wordscores','wordfish') else r.parameters,'result_integrity':result_quality(r.analysis_type,r.result) if r.status=='completed' else None} for r in rows]}

@router.get('/api/studies/{analysis_id}/export')
def export_study(analysis_id:str,user:User=Depends(current_user),db:Session=Depends(get_db)):
    overview=study(analysis_id,user,db)
    completed=[r for r in overview['analyses'] if r['status']=='completed']
    methods=' '.join(f"{r['analysis_type']} foi executado com parâmetros registrados {json.dumps(r['parameters'],ensure_ascii=False,default=str)}." for r in completed)
    payload={**overview,'methods_paragraph':methods,'results':{r['id']:named_result(db,db.get(AnalysisRun,r['id'])) for r in completed},'note':'Resultados computacionais exigem interpretação científica; resultados numéricos inválidos são sinalizados em result_integrity.'}
    return Response(json.dumps(payload,ensure_ascii=False,default=str),media_type='application/json',headers={'Content-Disposition':f'attachment; filename="radar-estudo-{overview["id"]}.json"'})

@router.get('/api/analyses')
def analyses(user: User=Depends(current_user),db: Session=Depends(get_db),page: int=Query(1,ge=1),page_size: int=Query(20,ge=1,le=100),search: str=Query('',max_length=200),status: str='',method: str='',start: date|None=None,end: date|None=None,include_total: bool=False):
    return search_analyses(db,user,page,page_size,search,status,method,start,end,include_total)


@router.post('/api/analyses',status_code=201)
def create_analysis(payload: NewAnalysis,user: User=Depends(current_user),db: Session=Depends(get_db)):
    dataset=dataset_access(db,user,payload.dataset_id)
    adapter=DatasetAdapter(dataset)
    
    # Encadeamento: herdar filtros da análise fonte
    source_analysis = None
    filters = dict(payload.filters)
    if payload.source_analysis_id:
        if payload.analysis_type=='contrast':
            raise HTTPException(422,'A comparação com um segundo recorte exige um novo estudo; não pode herdar o corpus preservado de outro estudo.')
        source_analysis = db.get(AnalysisRun, payload.source_analysis_id)
        if not source_analysis:
            raise HTTPException(404, 'Análise fonte não encontrada.')
        if source_analysis.user_id != user.id and user.role != 'ADMIN':
            raise HTTPException(403, 'Você não possui acesso à análise fonte.')
        from app.analyses.snapshots import snapshot_id
        if source_analysis.status!='completed' or not snapshot_id(db,source_analysis):
            raise HTTPException(409,'Para continuar o estudo, conclua uma análise com corpus preservado.')
        if payload.dataset_id and payload.dataset_id!=source_analysis.dataset_id:
            raise HTTPException(422,'O estudo deve usar o mesmo banco de dados.')
        if filters and filters!=source_analysis.filters:
            raise HTTPException(422,'O recorte mudou. Inicie um novo estudo para preservar a comparação.')
        dataset=db.get(DatasetRegistry,source_analysis.dataset_id)
        adapter=DatasetAdapter(dataset)
        filters=source_analysis.filters or {}
    if source_analysis:
        from app.models.entities import CorpusSnapshot
        count=db.get(CorpusSnapshot,snapshot_id(db,source_analysis)).document_count
    else:
        count=adapter.count(filters)
    if not count: raise HTTPException(422,'O recorte não contém documentos.')
    limit=settings.max_descriptive_documents if payload.analysis_type=='descriptive' else settings.max_corpus_documents
    if limit>0 and count>limit: raise HTTPException(422,f'Refine o recorte para até {limit} documentos neste método.')
    if payload.analysis_type=='network':
        if not adapter.supports_network:
            raise HTTPException(422,'Relações sociais indisponíveis neste dataset.')
        if source_analysis and dataset.adapter_config.get('network', {}).get('resolver') == 'source_hierarchy':
            from app.analyses.snapshots import batches
            with_batches = batches(db, snapshot_id(db, source_analysis))
            try:
                first_batch = next(with_batches, [])
            finally:
                with_batches.close()
            if not first_batch or 'network_exclusion' not in first_batch[0]:
                raise HTTPException(409,'Este corpus foi preservado antes do registro de vínculos. Inicie uma nova análise com o mesmo recorte para preservar a rede.')

    if payload.analysis_type not in {'descriptive','network'} and 'text' not in adapter.columns: raise HTTPException(422,'Texto indisponível neste dataset.')
    parameters=dict(payload.parameters)
    if payload.analysis_type in {'wordscores','wordfish'}:
        parameters.pop('reference_labels', None)
    if payload.analysis_type=='descriptive':
        dimensions = parameters.get('cross_dimensions')
        supported = [key for key in ('platform','layer1','layer2','layer3','layer4','collection') if key in adapter.columns]
        if dimensions is None:
            parameters['cross_dimensions'] = supported[:2] if len(supported) >= 2 else []
        elif not isinstance(dimensions,list) or len(dimensions) not in (0,2) or any(key not in supported for key in dimensions) or len(dimensions)!=len(set(dimensions)):
            raise HTTPException(422,'Selecione duas dimensões disponíveis e distintas, ou use apenas a contagem simples.')
    if payload.stopwords is not None: parameters['stopwords']=payload.stopwords
    if payload.analysis_type == 'lexical':
        for key, default, maximum in [('max_terms',100,1000),('window',5,50),('min_frequency',2,None)]:
            value = parameters.get(key,default)
            if type(value) is not int or value < 1 or (maximum and value > maximum):
                raise HTTPException(422, 'Use inteiros positivos, até 1.000 termos e janela de até 50 palavras.')
    if payload.analysis_type=='concordance':
        parameters.setdefault('ignore_accents',True)
        from app.analyses.concordance import options
        options(parameters)
        parameters.setdefault('window',5); parameters.setdefault('max_examples',50)
    if payload.analysis_type=='dictionary':
        parameters.setdefault('ignore_accents',True)
        from app.analyses.dictionary import DIMENSIONS, specifications
        specifications(parameters)
        if parameters.setdefault('dimension','platform') not in DIMENSIONS:
            raise HTTPException(422,'Dimensão do dicionário inválida.')
    if payload.analysis_type=='contrast':
        cf = parameters.get('contrast_filters')
        if not isinstance(cf,dict): raise HTTPException(422,'Informe os filtros do segundo recorte para a comparação.')
        second_count = adapter.count(cf)
        if not second_count: raise HTTPException(422,'O segundo recorte não contém documentos.')
        if limit > 0 and second_count > limit: raise HTTPException(422,f'Refine o segundo recorte para até {limit} documentos neste método.')
        if not parameters.get('label_a'): parameters['label_a']='Recorte A'
        if not parameters.get('label_b'): parameters['label_b']='Recorte B'
        parameters.setdefault('top_n',30)
        parameters['contrast_filters'] = cf
    if payload.analysis_type in {'sentiment','ner'}:
        prefix='sentiment' if payload.analysis_type=='sentiment' else 'ner'
        for key in ('provider','model','revision'): parameters.setdefault(key,getattr(settings,prefix+'_'+key))
        if not all(parameters.get(key) for key in ('provider','model','revision')): raise HTTPException(422,'Modelo, provider e revisão não configurados.')
    if payload.analysis_type=='bertopic':
        parameters.setdefault('long_text_strategy','chunk_mean')
        parameters.setdefault('embedding_model',settings.bertopic_embedding_model)
        parameters.setdefault('embedding_revision',settings.bertopic_embedding_revision)
        if not parameters['embedding_model'] or not parameters['embedding_revision']: raise HTTPException(422,'Modelo e revisão dos embeddings não configurados.')
    submission_key = hashlib.sha256(json.dumps(
        [dataset.id, payload.source_analysis_id, payload.name, payload.analysis_type, filters, parameters],
        sort_keys=True, ensure_ascii=False, separators=(',', ':'),
    ).encode()).hexdigest()
    siblings = select(AnalysisRun).where(AnalysisRun.user_id == user.id,
                                         AnalysisRun.submission_key == submission_key)
    existing = db.scalar(siblings.where(AnalysisRun.status.in_(['queued', 'running'])))
    if existing:
        return obj(existing)

    analysis = AnalysisRun(user_id=user.id, dataset_id=dataset.id, source_analysis_id=payload.source_analysis_id,
                           name=payload.name, analysis_type=payload.analysis_type, filters=filters,
                           parameters=parameters, document_count=count, submission_key=submission_key)
    db.add(analysis)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        existing = db.scalar(siblings.order_by(AnalysisRun.created_at.desc()).limit(1))
        if existing:
            return obj(existing)
        raise
    if source_analysis:
        from app.models.entities import RunLifecycle
        db.add(RunLifecycle(analysis_id=analysis.id,snapshot_id=snapshot_id(db,source_analysis)))
    audit(db,user,'analysis_created',analysis.id,{'dataset_id':dataset.id,'method':payload.analysis_type,'count':count,'source_analysis_id':payload.source_analysis_id})

    enqueue_analysis(db, analysis)
    return obj(analysis)


@router.get('/api/analyses/{analysis_id}')
def analysis_detail(analysis_id: str,user: User=Depends(current_user),db: Session=Depends(get_db)):
    analysis=analysis_access(db,user,analysis_id)
    if user.role=='ADMIN' and analysis.user_id!=user.id: audit(db,user,'ADMIN_VIEW_ANALYSIS',analysis.id)
    data={k:v for k,v in obj(analysis).items() if k!='result'}
    start = analysis.started_at or analysis.created_at
    data['duration']=(analysis.completed_at-start).total_seconds() if analysis.completed_at and start else None
    current_adapter = dataset_access(db,user,analysis.dataset_id).adapter_config
    recorded_adapter = (analysis.result or {}).get('provenance', {}).get('metadata', {}).get('adapter')
    adapter_config = recorded_adapter or current_adapter
    data['has_probability'] = any('hate_probability' in fields for fields in [adapter_config.get('fields', {}), adapter_config.get('classification_join',{}).get('fields',{}), *[join.get('fields',{}) for join in adapter_config.get('classification_joins', [])]])
    from app.models.entities import RunLifecycle
    from app.analyses.snapshots import snapshot_id
    lifecycle=db.get(RunLifecycle,analysis.id)
    from app.models.entities import RunTelemetry
    telemetry=db.get(RunTelemetry,analysis.id)
    data['execution']={'stage':lifecycle.stage if lifecycle else analysis.status,'heartbeat_at':lifecycle.heartbeat_at if lifecycle else None,'snapshot_id':snapshot_id(db,analysis)}
    data['execution']['metrics']=telemetry.metrics if telemetry else {}
    if analysis.status=='completed':data['result_integrity']=result_quality(analysis.analysis_type,analysis.result)
    return {**data,'validations':[obj(v) for v in db.scalars(select(TopicValidation).where(TopicValidation.analysis_id==analysis_id))]}


@router.post('/api/analyses/{analysis_id}/cancel')
def cancel(analysis_id: str,user: User=Depends(current_user),db: Session=Depends(get_db)):
    analysis=analysis_access(db,user,analysis_id)
    from sqlalchemy import update
    changed=db.execute(update(AnalysisRun).where(AnalysisRun.id==analysis_id,AnalysisRun.status.in_(['queued','running'])).values(status='cancelled',completed_at=now()))
    if not changed.rowcount:raise HTTPException(409,'Análise já finalizada.')
    audit(db,user,'analysis_cancelled',analysis.id);db.refresh(analysis)
    return obj(analysis)


@router.post('/api/analyses/{analysis_id}/reproduce')
def reproduce(analysis_id: str,user: User=Depends(current_user),db: Session=Depends(get_db)):
    source=analysis_access(db,user,analysis_id)
    recorded=(source.result or {}).get('provenance',{}).get('parameters',source.parameters)
    recorded=dict(recorded)
    if source.analysis_type=='bertopic':recorded.setdefault('long_text_strategy','truncate')
    from app.analyses.snapshots import snapshot_id
    from app.models.entities import RunLifecycle
    preserved=snapshot_id(db,source)
    if preserved:
        clone=AnalysisRun(user_id=user.id,dataset_id=source.dataset_id,name=(source.name+' (reprodução)')[:200],analysis_type=source.analysis_type,filters=source.filters,parameters=recorded,document_count=source.document_count)
        db.add(clone);db.flush();db.add(RunLifecycle(analysis_id=clone.id,snapshot_id=preserved));db.commit()
        audit(db,user,'reproduce_snapshot',clone.id,{'snapshot_id':preserved})
        enqueue_analysis(db, clone)
        return obj(clone)
    return create_analysis(NewAnalysis(name=(source.name+' (reprodução)')[:200],dataset_id=source.dataset_id,analysis_type=source.analysis_type,filters=source.filters,parameters=recorded),user,db)


@router.post('/api/analyses/{analysis_id}/validations',status_code=201)
def validate_topic(analysis_id: str,payload: Validation,user: User=Depends(current_user),db: Session=Depends(get_db)):
    analysis=analysis_access(db,user,analysis_id)
    topics=(analysis.result or {}).get('topics',[])
    if analysis.status!='completed' or str(payload.topic_id) not in {str(t.get('id',t.get('topic_id'))) for t in topics}: raise HTTPException(422,'Tópico não encontrado nesta análise.')
    validation=TopicValidation(analysis_id=analysis.id,user_id=user.id,**payload.model_dump())
    db.add(validation); audit(db,user,'topic_validated',analysis.id,{'topic_id':payload.topic_id})
    return obj(validation)


@router.get('/api/analyses/{analysis_id}/topics/{topic_id}/documents')
def topic_documents(analysis_id: str,topic_id: str,page: int=1,page_size: int=20,order: Literal['source','score_desc']='score_desc',platform:str='',category:str='',user: User=Depends(current_user),db: Session=Depends(get_db)):
    if page<1 or not 1<=page_size<=100: raise HTTPException(422,'Paginação inválida.')
    analysis=analysis_access(db,user,analysis_id)
    assignments=(analysis.result or {}).get('assignments',[])
    ids=[row['document_id'] for row in assignments if str(row.get('topic_id'))==topic_id]
    from app.analyses.snapshots import documents as preserved_documents
    preserved=preserved_documents(db,analysis,page,page_size,ids=ids,order=order,platform=platform,category=category,
        scores={str(a['document_id']):a.get('score') for a in assignments if str(a['topic_id'])==topic_id})
    if preserved is not None:return preserved
    if platform or category:
        raise HTTPException(409,'Filtros de tópico exigem um recorte preservado.')
    selected=ids[(page-1)*page_size:page*page_size]
    if not selected: return {'total':len(ids),'items':[],'page':page,'page_size':page_size}
    dataset=dataset_access(db,user,analysis.dataset_id)
    adapter=DatasetAdapter(dataset)
    filters={**analysis.filters,'id':selected}
    from app.analyses.units import public_document
    return {'total':len(ids),'items':[public_document(r) for r in adapter.records(filters,limit=page_size)],'page':page,'page_size':page_size}


@router.get('/api/analyses/{analysis_id}/lexical-forms')
def lexical_forms(analysis_id: str, user: User=Depends(current_user), db: Session=Depends(get_db)):
    from collections import Counter
    from .lexical import tokenizer
    from .snapshots import snapshot_id, batches
    run = analysis_access(db,user,analysis_id)
    if run.analysis_type != 'lexical' or run.status != 'completed':
        raise HTTPException(409,'A consulta exige uma análise léxica concluída.')
    identifier = snapshot_id(db,run)
    if not identifier:
        raise HTTPException(409,'Não há recorte preservado para recuperar as formas.')
    terms = run.result.get('terms',[])
    forms = {t['term']:Counter() for t in terms}
    prepare = tokenizer(run.parameters,forms)
    for batch in batches(db,identifier):
        for row in batch:
            prepare(row.get('text'))
    if any(sum(forms[t['term']].values()) != t['frequency'] for t in terms):
        raise HTTPException(409,'A contagem atual difere da original. Refaça a análise para consultar as formas.')
    return {term:dict(counter.most_common()) for term,counter in forms.items()}


@router.get('/api/analyses/{analysis_id}/occurrences')
def occurrences(analysis_id: str, page: int=Query(1,ge=1), page_size: int=Query(20,ge=1,le=100),
                platform: str='', order: Literal['source','platform','date','left','right','random']='source',
                category:str='', term:str='', start:date|None=None, end:date|None=None, summary:bool=False,
                user: User=Depends(current_user), db: Session=Depends(get_db)):
    from app.models.entities import ConcordanceOccurrence as Occurrence
    analysis = analysis_access(db,user,analysis_id)
    if analysis.analysis_type != 'concordance' or analysis.status != 'completed':
        raise HTTPException(409,'Conclua a concordância para consultar as ocorrências.')
    if not (analysis.result or {}).get('indexed_occurrences'):
        raise HTTPException(409,'Reconfigure esta execução histórica para paginar todas as ocorrências.')
    query = select(Occurrence.example).where(Occurrence.analysis_id == analysis_id)
    if platform:
        query = query.where(Occurrence.platform == platform)
    from datetime import datetime, time, timedelta
    from zoneinfo import ZoneInfo
    zone = ZoneInfo((analysis.result or {}).get('date_timezone') or 'America/Sao_Paulo')
    if start:
        query = query.where(Occurrence.occurred_at >= datetime.combine(start,time.min,zone))
    if end:
        query = query.where(Occurrence.occurred_at < datetime.combine(end+timedelta(days=1),time.min,zone))
    if start and end and start > end:
        raise HTTPException(422,'A data inicial deve anteceder a final.')
    if category:
        import sqlalchemy as sa
        if db.get_bind().dialect.name == 'postgresql':
            from sqlalchemy.dialects.postgresql import JSONB
            query = query.where(sa.cast(Occurrence.example['layer2'],JSONB).contains([category]))
        else:
            labels = func.json_each(Occurrence.example, '$.layer2').table_valued('value')
            query = query.where(sa.exists(select(1).select_from(labels).where(labels.c.value==category)))
    if term:
        query = query.where(func.coalesce(Occurrence.example['matched'].as_string(),
                            func.lower(Occurrence.example['term'].as_string()))==term.casefold())
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    extra = {}
    if summary:
        from .concordance import OccurrenceSummary
        stats = OccurrenceSummary(str(zone))
        for item in db.scalars(query.execution_options(yield_per=500)):
            stats.add(item)
        extra['occurrence_summary'] = stats.groups
    if order == 'random':
        from sqlalchemy import BigInteger, cast
        query = query.order_by((cast(Occurrence.position,BigInteger) * 1103515245 + 12345) % 2147483647)
    order_field = {'platform':Occurrence.platform,'date':Occurrence.occurred_at,
                   'left':Occurrence.left_neighbor,'right':Occurrence.right_neighbor}.get(order)
    if order_field is not None:
        query = query.order_by(order_field.asc().nulls_last())
    query = query.order_by(Occurrence.position).offset((page-1)*page_size).limit(page_size)
    from app.analyses.units import public_occurrence
    return {**extra,'items': [public_occurrence(row) for row in db.scalars(query)], 'total':total, 'page':page, 'page_size':page_size}


@router.get('/api/analyses/{analysis_id}/export')
def export(analysis_id: str,format: Literal['json','csv']='json',user: User=Depends(current_user),db: Session=Depends(get_db)):
    analysis=analysis_access(db,user,analysis_id)
    audit(db,user,'analysis_export',analysis.id,{'format':format})
    quality=result_quality(analysis.analysis_type,analysis.result) if analysis.status=='completed' else None
    exported={**obj(analysis),'result':named_result(db,analysis)}
    if quality:exported={**exported,'result':{**exported['result'],'integrity':quality}}
    if format=='json': return Response(json.dumps(exported,default=str,ensure_ascii=False),media_type='application/json',headers={'Content-Disposition':f'attachment; filename="radar-{analysis.id}.json"'})
    stream=io.StringIO(); writer=csv.writer(stream); writer.writerow(['field','value'])
    for key,value in (exported.get('result') or {}).items():
        cell=json.dumps(value,ensure_ascii=False,default=str)
        writer.writerow([key, "'"+cell if cell.startswith(('=','+','-','@')) else cell])
    return Response(stream.getvalue(),media_type='text/csv',headers={'Content-Disposition':f'attachment; filename="radar-{analysis.id}.csv"'})


@router.get('/api/analyses/{analysis_id}/results')
def results(analysis_id: str,user: User=Depends(current_user),db: Session=Depends(get_db)):
    analysis=analysis_access(db,user,analysis_id)
    if analysis.status!='completed': raise HTTPException(409,'Resultados ainda não disponíveis.')
    data={k:v for k,v in named_result(db,analysis).items() if k!='assignments'}
    quality=result_quality(analysis.analysis_type,analysis.result)
    if quality:data['integrity']=quality
    return data


@router.get('/api/analyses/{analysis_id}/documents')
def documents(analysis_id: str,page: int=Query(1,ge=1),page_size: int=Query(20,ge=1,le=100),user: User=Depends(current_user),db: Session=Depends(get_db),dimension: Literal['platform','collection','author','layer1','layer2','layer3','layer4','keyword','period']|None=None,value: str=Query('',max_length=500),order: Literal['source','score_desc','score_asc','random','hits']='source',matches:bool=False,term:str='',dictionary:str='',pair:str='',document_id:str=''):
    analysis=analysis_access(db,user,analysis_id)
    if dimension and not value:raise HTTPException(422,'Selecione um valor para explorar os textos.')
    if dimension=='period':
        try:date.fromisoformat(value+'-01-01' if len(value)==4 else value+'-01' if len(value)==7 else value)
        except ValueError:raise HTTPException(422,'Período inválido.')
    from app.analyses.snapshots import documents as preserved_documents
    from .reading import reader
    review = reader(analysis,term,dictionary,pair) if matches else None
    preserved=preserved_documents(db,analysis,page,page_size,dimension,value,order=order,
                                  review=review,ids=[document_id] if document_id else None)
    if preserved is not None:return preserved
    if matches or document_id: raise HTTPException(409,'Consulta exige corpus preservado nesta execução.')
    if order!='source':raise HTTPException(409,'Ordenação exige corpus preservado nesta execução.')
    adapter=DatasetAdapter(dataset_access(db,user,analysis.dataset_id))
    from app.analyses.units import public_document
    if dimension:
        if not value: raise HTTPException(422,'Selecione um valor para explorar os textos.')
        extra = {dimension:value}
        if dimension == 'layer1':
            from sqlalchemy import Boolean
            column = adapter.columns.get('layer1')
            if column is not None and isinstance(column.type, Boolean):
                if value.lower() not in ('true','false'): raise HTTPException(422,'Classificação inválida.')
                extra = {'layer1':value.lower()=='true'}
        if dimension == 'period':
            import calendar
            try:
                if len(value)==4: first=date(int(value),1,1); last=date(int(value),12,31)
                elif len(value)==7:
                    year,month=map(int,value.split('-')); first=date(year,month,1); last=date(year,month,calendar.monthrange(year,month)[1])
                else: first=last=date.fromisoformat(value)
                extra={'start_date':first.isoformat(),'end_date':last.isoformat()}
            except ValueError: raise HTTPException(422,'Período inválido.')
        # Intersect conditions; never replace a previously recorded corpus restriction.
        query=adapter.query(analysis.filters).where(adapter.query(extra).whereclause)
        with adapter.engine.connect() as connection:
            total=connection.scalar(select(func.count()).select_from(query.subquery()))
            items=[public_document(dict(r)) for r in connection.execute(query.order_by(adapter.columns['id']).limit(page_size).offset((page-1)*page_size)).mappings()]
        return {'total':total,'items':items,'page':page,'selection':extra}
    return {'total':adapter.count(analysis.filters),'items':[public_document(r) for r in adapter.records(analysis.filters,limit=page_size,offset=(page-1)*page_size)],'page':page}


@router.post('/api/analyses/{analysis_id}/topics/{topic_id}/validation',status_code=201)
def topic_validation(analysis_id: str,topic_id: str,payload: TopicInterpretation,user: User=Depends(current_user),db: Session=Depends(get_db)):
    return validate_topic(analysis_id,Validation(topic_id=topic_id,**payload.model_dump()),user,db)


@router.get('/api/analyses/{analysis_id}/status')
def analysis_status(analysis_id: str,user: User=Depends(current_user),db: Session=Depends(get_db)):
    run=analysis_access(db,user,analysis_id)
    return {'id':run.id,'status':run.status,'progress':run.progress,'error':run.error}


@router.get('/api/analyses/{analysis_id}/topics')
def topics(analysis_id: str,user: User=Depends(current_user),db: Session=Depends(get_db)):
    return named_result(db,analysis_access(db,user,analysis_id)).get('topics',[])


@router.get('/api/analyses/{analysis_id}/topics/{topic_id}')
def topic_detail(analysis_id: str,topic_id: str,user: User=Depends(current_user),db: Session=Depends(get_db)):
    for topic in topics(analysis_id,user,db):
        if str(topic.get('id'))==topic_id:return topic
    raise HTTPException(404,'Tópico não encontrado.')


@router.post('/api/analyses/{analysis_id}/topics/regroup')
def regroup_topics(analysis_id:str,payload:dict,user:User=Depends(current_user),db:Session=Depends(get_db)):
    from .regroup import regroup
    from .snapshots import snapshot_id
    from app.models.entities import RunLifecycle, now
    source = analysis_access(db,user,analysis_id)
    identifier = snapshot_id(db,source)
    if not identifier or source.status!='completed' or source.analysis_type!='bertopic' or not source.result.get('assignments'):
        raise HTTPException(409,'A redução exige atribuições e corpus preservados do BERTopic.')
    try:
        result = regroup(source.result,payload.get('target'),payload.get('pair'))
    except (TypeError,ValueError,KeyError) as exc:
        raise HTTPException(422,'Confira a seleção de tópicos.' if not isinstance(exc,ValueError) else str(exc))
    child = AnalysisRun(user_id=user.id,dataset_id=source.dataset_id,source_analysis_id=source.id,
                        name=(source.name[:170]+' · tópicos agrupados'),analysis_type=source.analysis_type,
                        filters=source.filters,parameters=source.parameters,document_count=source.document_count,
                        status='completed',result=result,progress=100,completed_at=now())
    db.add(child)
    db.flush()
    db.add(RunLifecycle(analysis_id=child.id,snapshot_id=identifier,stage='Concluída'))
    audit(db,user,'regroup_topics',child.id,{'parent':source.id,'count':len(result['topics'])})
    return {'id':child.id}


@router.post('/api/analyses/{analysis_id}/topics/merge')
def merge_topics(analysis_id: str,payload: dict,user: User=Depends(current_user),db: Session=Depends(get_db)):
    analysis=analysis_access(db,user,analysis_id)
    if analysis.status!='completed': raise HTTPException(409,'Análise não concluída.')
    result=analysis.result or {}
    topics=result.get('topics',[])
    assignments=result.get('assignments',[])
    left_id=int(payload['left_id']); right_id=int(payload['right_id'])
    if left_id==right_id: raise HTTPException(422,'Selecione dois tópicos distintos.')
    left=next((t for t in topics if int(t.get('id',t.get('topic_id',-1)))==left_id),None)
    right=next((t for t in topics if int(t.get('id',t.get('topic_id',-1)))==right_id),None)
    if not left or not right: raise HTTPException(404,'Um dos tópicos não foi encontrado.')
    # Merge terms: keep left terms, add right terms not already present
    left_terms={t['term']:t for t in left.get('terms',[])}
    for t in right.get('terms',[]):
        if t['term'] not in left_terms:
            left_terms[t['term']]=t
    merged_terms=sorted(left_terms.values(),key=lambda x:float(x.get('weight',0)),reverse=True)[:int(left.get('top_n',10) or 10)]
    left['terms']=merged_terms
    left['count']=sum(1 for a in assignments if int(a.get('topic_id')) in (left_id,right_id))
    left['proportion']=left['count']/max(1,result.get('eligible_documents',analysis.document_count) or 1)
    # Update assignments: right -> left
    for a in assignments:
        if int(a.get('topic_id'))==right_id:
            a['topic_id']=left_id
    # Remove right topic
    result['topics']=[t for t in topics if int(t.get('id',t.get('topic_id',-1)))!=right_id]
    from collections import Counter
    for dimension,rows in result.get('topic_crossings',{}).items():
        merged=Counter()
        for row in rows:
            key=(left_id if row['topic_id']==right_id else row['topic_id'],row['value'])
            merged[key]+=row['count']
        result['topic_crossings'][dimension]=[{'topic_id':topic,'value':value,'count':count} for (topic,value),count in sorted(merged.items())]
    from app.analyses.topic_quality import diagnostics
    result['topic_diagnostics']=diagnostics(result['topics'],result.get('eligible_documents',analysis.document_count))
    analysis.result=result
    from sqlalchemy.orm.attributes import flag_modified
    flag_modified(analysis, "result")
    from app.models.entities import AuditLog
    db.add(AuditLog(user_id=user.id,action='TOPICS_MERGED',resource_id=analysis.id,details={'left_id':left_id,'right_id':right_id,'merged_terms_count':len(merged_terms)}))
    db.commit()
    return {'ok':True,'merged_into':left_id,'removed':right_id,'new_count':left['count']}

@router.get('/api/analyses/{analysis_id}/entities/{entity_index}/documents')
def entity_documents(analysis_id: str,entity_index: int,page: int=Query(1,ge=1),page_size: int=Query(20,ge=1,le=100),user: User=Depends(current_user),db: Session=Depends(get_db)):
    run=analysis_access(db,user,analysis_id)
    entities=(run.result or {}).get('entities',[])
    if not 0<=entity_index<len(entities):raise HTTPException(404,'Entidade não encontrada.')
    ids=entities[entity_index]['document_ids'];subset=ids[(page-1)*page_size:page*page_size]
    adapter=DatasetAdapter(dataset_access(db,user,run.dataset_id))
    from app.analyses.units import public_document
    return {'total':len(ids),'items':[public_document(r) for r in adapter.records({**run.filters,'id':subset},limit=page_size)] if subset else [],'page':page}

