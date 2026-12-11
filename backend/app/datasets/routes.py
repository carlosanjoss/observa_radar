import codecs
import csv
from itertools import islice
from tempfile import SpooledTemporaryFile

from fastapi import APIRouter, Request
from starlette.concurrency import run_in_threadpool
from app.api.common import *
from app.datasets.csv_source import MAX_CSV_BYTES, MAX_CSV_MIB, csv_reader, csv_rows, import_csv

router = APIRouter()


@router.post('/api/datasets/csv')
async def upload_csv(
    request: Request, filename: str, separator: Literal['comma', 'semicolon', 'tab'],
    partial: bool = False,
    user: User = Depends(current_user), db: Session = Depends(get_db),
):
    if not filename.lower().endswith('.csv') or len(filename) > 240 or not filename.isprintable():
        raise HTTPException(422, 'Selecione um arquivo com extensão .csv.')
    if request.headers.get('content-type') != 'text/csv':
        raise HTTPException(415, 'Envie um arquivo CSV.')
    mapping = request.headers.get('x-csv-mapping')
    if partial and mapping is not None:
        raise HTTPException(422, 'Envie o arquivo completo para importar.')
    encoding = 'utf-8-sig'
    decoder = codecs.getincrementaldecoder(encoding)()

    def process():
        try:
            delimiter = {'comma': ',', 'semicolon': ';', 'tab': '\t'}[separator]
            content.seek(0)
            headers, reader = csv_reader(content, delimiter, encoding)
            if mapping is None:
                samples = []
                try:
                    for _, row in islice(csv_rows(headers, reader), 3):
                        samples.append([cell[:160] for cell in row])
                except csv.Error as error:
                    if not partial or str(error) != 'unexpected end of data':
                        raise
                if not samples and not partial:
                    raise ValueError('O arquivo precisa ter pelo menos uma linha de dados.')
                return {'columns': headers, 'samples': samples}
            try:
                selected = json.loads(mapping)
            except json.JSONDecodeError:
                raise ValueError('Mapeamento de colunas inválido.') from None
            dataset, count = import_csv(db, user, filename, selected, headers, reader)
            audit(db, user, 'csv_imported', dataset.id, {'count': count})
            return {'dataset': obj(dataset), 'count': count}
        except csv.Error as error:
            raise ValueError('CSV inválido. Confira as aspas e o separador; células devem ter até 128 Ki caracteres.') from error

    with SpooledTemporaryFile(max_size=1024 * 1024) as content:
        size = 0
        limit = 1024 * 1024 if partial else MAX_CSV_BYTES
        async for chunk in request.stream():
            size += len(chunk)
            if size > limit:
                raise HTTPException(413, f'O CSV deve ter até {MAX_CSV_MIB} MiB e a amostra até 1 MiB.')
            if b'\x00' in chunk:
                raise ValueError('O arquivo deve ser um CSV de texto, em UTF-8 ou Windows-1252.')
            if encoding == 'utf-8-sig':
                try:
                    decoder.decode(chunk)
                except UnicodeDecodeError:
                    encoding = 'cp1252'
            await run_in_threadpool(content.write, chunk)
        if encoding == 'utf-8-sig':
            try:
                decoder.decode(b'', final=True)
            except UnicodeDecodeError:
                encoding = 'cp1252'
        return await run_in_threadpool(process)


class CorpusUnits(Corpus):
    source_analysis_id: str | None = None
    unit: Literal['document','author']='document'
    search: str = Field('',max_length=200)

@router.post('/api/corpus/units')
def corpus_units(payload:CorpusUnits,user:User=Depends(current_user),db:Session=Depends(get_db)):
    if payload.source_analysis_id:
        from app.analyses.snapshots import batches, snapshot_id
        from app.analyses.units import author_key, text_preview

        source = analysis_access(db, user, payload.source_analysis_id)
        identifier = snapshot_id(db, source)
        if not identifier or source.dataset_id != payload.dataset_id or source.filters != payload.filters:
            raise HTTPException(409, 'O recorte diverge do estudo preservado.')
        offset = (payload.page - 1) * payload.page_size
        search = payload.search.casefold().strip()
        rows = []
        total = 0
        authors = {}
        for batch in batches(db, identifier):
            for document in batch:
                key = str(document['id']) if payload.unit == 'document' else author_key(document.get('platform'), document.get('author'))
                if key is None:
                    continue
                body = str(document.get('text') or '')
                matched = not search or search in key.casefold() or search in body.casefold()
                if payload.unit == 'author':
                    entry = authors.setdefault(key, {'id':key,'platform':document.get('platform'),'text':text_preview(body),'document_count':0,'matched':False})
                    entry['document_count'] += 1
                    entry['matched'] |= matched
                elif matched:
                    if offset <= total < offset + payload.page_size + 1:
                        rows.append({'id':key,'platform':document.get('platform'),'text':text_preview(body),'document_count':1})
                    total += 1
        if payload.unit == 'author':
            matched_rows = [{k: v for k,v in row.items() if k != 'matched'}
                            for row in authors.values() if row['matched']]
            rows = sorted(matched_rows, key=lambda row: (row['platform'] or '', row['id']))[offset:offset+payload.page_size+1]
        for item in rows:
            caption = item['id'] if payload.unit == 'author' else 'ID ' + item['id']
            item['label'] = f"{caption} · {item['platform'] or 'Sem plataforma'}"
        return {'items':rows[:payload.page_size],'has_more':len(rows)>payload.page_size,
                'page':payload.page,'unit_identity':'platform_author'}
    adapter=DatasetAdapter(dataset_access(db,user,payload.dataset_id))
    return adapter.units(payload.filters,payload.unit,payload.search,payload.page,payload.page_size)

@router.get('/api/datasets')
def datasets(user: User=Depends(current_user),db: Session=Depends(get_db)):
    query=select(DatasetRegistry).where(DatasetRegistry.is_active==True)
    if user.role!='ADMIN': query=query.join(DatasetPermission,DatasetRegistry.id==DatasetPermission.dataset_id).where(DatasetPermission.user_id==user.id)
    return [obj(d) for d in db.scalars(query) if not d.adapter_config.get('archived',False)]


@router.get('/api/datasets/{dataset_id}/metadata')
def metadata(dataset_id: str,user: User=Depends(current_user),db: Session=Depends(get_db)):
    return DatasetAdapter(dataset_access(db,user,dataset_id)).metadata()


@router.post('/api/corpus/preview')
def preview(payload: Corpus,user: User=Depends(current_user),db: Session=Depends(get_db)):
    adapter=DatasetAdapter(dataset_access(db,user,payload.dataset_id))
    total=adapter.count(payload.filters)
    rows=adapter.records(payload.filters,limit=payload.page_size,offset=(payload.page-1)*payload.page_size)
    audit(db,user,'corpus_preview',payload.dataset_id,{'filters':payload.filters,'count':total})
    from app.analyses.units import public_document
    return {'total':total,'items':[public_document(row) for row in rows],'page':payload.page,'page_size':payload.page_size}


@router.get('/api/datasets/{dataset_id}')
def dataset_detail(dataset_id: str,user: User=Depends(current_user),db: Session=Depends(get_db)):
    return obj(dataset_access(db,user,dataset_id))


@router.get('/api/datasets/{dataset_id}/filters')
def dataset_filters(dataset_id: str,user: User=Depends(current_user),db: Session=Depends(get_db)):
    return metadata(dataset_id,user,db)['values']


@router.get('/api/datasets/{dataset_id}/platforms')
def dataset_platforms(dataset_id: str,user: User=Depends(current_user),db: Session=Depends(get_db)):
    return metadata(dataset_id,user,db)['values'].get('platform',[])

@router.get('/api/datasets/{dataset_id}/date-range')
def dataset_date_range(dataset_id: str,user: User=Depends(current_user),db: Session=Depends(get_db)):
    dataset=dataset_access(db,user,dataset_id)
    adapter=DatasetAdapter(dataset)
    if 'created_at' not in adapter.columns:
        return {'min':None,'max':None}
    from sqlalchemy import func,select
    with adapter.engine.connect() as conn:
        result=conn.execute(select(func.min(adapter.columns['created_at']),func.max(adapter.columns['created_at'])).select_from(adapter.table))
        row=result.first()
    if not row or row[0] is None:
        return {'min':None,'max':None}
    return {'min':row[0].isoformat() if row[0] else None,'max':row[1].isoformat() if row[1] else None}

@router.get('/api/datasets/{dataset_id}/summary')
def dataset_summary(dataset_id:str,user:User=Depends(current_user),db:Session=Depends(get_db)):
    from sqlalchemy import func,select
    adapter=DatasetAdapter(dataset_access(db,user,dataset_id))
    columns=adapter.columns
    with adapter.engine.connect() as conn:
        total=conn.scalar(select(func.count()).select_from(adapter.table))
        dates=conn.execute(select(func.min(columns['created_at']),func.max(columns['created_at'])).select_from(adapter.table)).one() if 'created_at' in columns else (None,None)
        platforms=list(conn.scalars(select(columns['platform']).distinct().select_from(adapter.table).where(columns['platform'].is_not(None)).limit(20))) if 'platform' in columns else []
    return {'total':total,'start':dates[0],'end':dates[1],'platforms':platforms,'note':'Período disponível na fonte; o recorte de pesquisa pode ser menor.'}



class SelectionRequest(Input):
    dataset_id: str
    filters: dict = Field(default_factory=dict)
    source_analysis_id: str | None = None


def selection_batches(payload, user, db, fields=None):
    adapter = DatasetAdapter(dataset_access(db, user, payload.dataset_id))
    if payload.source_analysis_id:
        from app.analyses.snapshots import snapshot_id, batches
        source = analysis_access(db, user, payload.source_analysis_id)
        identifier = snapshot_id(db, source)
        if not identifier or source.dataset_id != payload.dataset_id or source.filters != payload.filters:
            raise HTTPException(422, 'O recorte diverge do estudo preservado.')
        yield from batches(db, identifier)
    else:
        with adapter.read_connection() as conn:
            rows = conn.execution_options(stream_results=True).execute(adapter.query(payload.filters, fields)).mappings()
            try:
                yield from rows.partitions(2000)
            finally:
                rows.close()


class TermSuggestions(SelectionRequest):
    stopwords: list[str] = Field(default_factory=list, max_length=10000)
    limit: int = Field(default=50, ge=1, le=500)


@router.post('/api/corpus/terms/suggestions')
def term_suggestions(payload: TermSuggestions, user: User = Depends(current_user), db: Session = Depends(get_db)):
    import random
    from collections import Counter
    from app.analyses.text import tokens
    rng = random.Random(42)
    adapter = DatasetAdapter(dataset_access(db,user,payload.dataset_id))
    if 'text' not in adapter.columns:
        raise HTTPException(422,'Texto indisponível neste dataset.')
    if not payload.source_analysis_id:
        # Select random keys before fetching long text fields.
        id_query = adapter.query(payload.filters, ['id']).order_by(func.random()).limit(2000)
        with adapter.read_connection() as conn:
            sample = list(conn.scalars(select(adapter.columns['text']).where(adapter.columns['id'].in_(id_query))))
    else:
        sample = []
        seen = 0
        for batch in selection_batches(payload,user,db,['text']):
            for row in batch:
                seen += 1
                index = len(sample) if seen <= 2000 else rng.randrange(seen)
                if index == len(sample) and seen <= 2000:
                    sample.append(row.get('text'))
                elif index < len(sample):
                    sample[index] = row.get('text')
    stops = {word.casefold() for word in payload.stopwords}
    counts = Counter(term for value in sample if value for term in tokens(value,stops))
    return {'sample_size':len(sample),'items':[{'term':term,'count':n} for term,n in counts.most_common(payload.limit)]}


class ReferenceGroups(SelectionRequest):
    groups: list[dict] = Field(max_length=20)


@router.post('/api/corpus/reference-groups')
def reference_groups(payload: ReferenceGroups, user: User = Depends(current_user), db: Session = Depends(get_db)):
    from app.analyses.scaling import _validate_groups, _group_matches
    _validate_groups(payload.groups)
    counts = {g['id']:{'id':g['id'],'count':0,'overlap':0,'short_texts':0} for g in payload.groups}
    for batch in selection_batches(payload,user,db,['platform','layer2','created_at','text']):
        for row in batch:
            matches = [g['id'] for g in payload.groups if _group_matches(row,g)]
            short_text = len(str(row.get('text') or '').strip()) < 80
            for key in matches:
                counts[key]['short_texts'] += int(short_text)
                counts[key]['count'] += 1
                counts[key]['overlap'] += int(len(matches)>1)
    return {'groups':list(counts.values())}
