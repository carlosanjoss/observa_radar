"""Immutable, compressed corpus batches in the application database."""
import gzip,json,hashlib,heapq,sqlite3
from sqlalchemy import select
from app.models.entities import CorpusSnapshot,CorpusChunk,RunLifecycle

def snapshot_id(db,run):
    lifecycle=db.get(RunLifecycle,run.id)
    candidate=lifecycle.snapshot_id if lifecycle and lifecycle.snapshot_id else run.id
    snapshot=db.get(CorpusSnapshot,candidate)
    return candidate if snapshot and snapshot.ready else None

def batches(db,identifier):
    snapshot=db.get(CorpusSnapshot,identifier)
    if not snapshot or not snapshot.ready:raise ValueError('Corpus preservado incompleto.')
    digest=hashlib.sha256();count=0
    positions=db.scalars(select(CorpusChunk.position).where(CorpusChunk.analysis_id==identifier).order_by(CorpusChunk.position)).all()
    for position in positions:
        row=db.get(CorpusChunk,(identifier,position))
        records=json.loads(gzip.decompress(row.payload))
        for record in records:
            digest.update(json.dumps(record,sort_keys=True,ensure_ascii=False).encode());digest.update(b'\n');count+=1
        yield records
        db.expunge(row)
    if count!=snapshot.document_count or digest.hexdigest()!=snapshot.sha256:raise ValueError('Corpus preservado com falha de integridade. Consulte o administrador.')

def capture(db,run,source_batches,checkpoint):
    existing=db.get(CorpusSnapshot,run.id)
    if existing and existing.ready:return existing
    from sqlalchemy import delete
    db.execute(delete(CorpusChunk).where(CorpusChunk.analysis_id==run.id))
    snapshot=existing or CorpusSnapshot(analysis_id=run.id)
    snapshot.ready=False;db.add(snapshot);db.commit()
    digest=hashlib.sha256();count=0
    for index,records in enumerate(source_batches):
        checkpoint('Preservando corpus',10,{'processed_documents':count,'phase':'snapshot'})
        normalized=json.loads(json.dumps(records,ensure_ascii=False,default=str))
        for record in normalized:
            digest.update(json.dumps(record,sort_keys=True,ensure_ascii=False).encode());digest.update(b'\n')
        db.add(CorpusChunk(analysis_id=run.id,position=index,payload=gzip.compress(json.dumps(normalized,ensure_ascii=False).encode())))
        count+=len(records);db.commit()
    checkpoint('Corpus preservado',30,{'processed_documents':count,'phase':'snapshot'})
    snapshot.document_count=count;snapshot.sha256=digest.hexdigest();snapshot.ready=True;db.commit()
    return snapshot

def documents(db,run,page,page_size,dimension=None,value='',ids=None,order='source',review=None, platform='',category='',scores=None):
    identifier=snapshot_id(db,run)
    if not identifier:return None
    from .descriptive import local_day
    from .units import public_document, public_probability

    wanted = set(map(str, ids)) if ids is not None else None
    timezone = (run.result or {}).get('date_timezone')
    legacy_period = getattr(run, 'analysis_type', None) == 'descriptive' and not timezone
    offset, end = (page - 1) * page_size, page * page_size
    total = 0
    seek = value.casefold()

    def eligible():
        nonlocal total
        for batch in batches(db, identifier):
            for row in batch:
                if wanted is not None and str(row.get('id')) not in wanted:
                    continue
                if dimension == 'keyword' and seek not in str(row.get('text') or '').casefold():
                    continue
                if dimension == 'period':
                    raw = row.get('created_at') or row.get('date')
                    day = str(raw or '') if legacy_period else local_day(raw, timezone or 'America/Sao_Paulo')
                    if not day.startswith(value):
                        continue
                if dimension and dimension not in ('keyword', 'period'):
                    values = row.get(dimension)
                    values = values if isinstance(values, list) else [values]
                    if seek not in [str(v).casefold() for v in values]:
                        continue
                if platform and row.get('platform') != platform:
                    continue
                labels = row.get('layer2') or []
                if category and category not in (labels if isinstance(labels,list) else [labels]):
                    continue
                if review:
                    info = review(row)
                    if info is None:
                        continue
                    row = {**row, '_reading': info}
                if scores is not None:
                    row = {**row, '_reading': {'topic_score':scores.get(str(row['id']))}}
                total += 1
                yield total - 1, row

    def sort_key(entry):
        ordinal, row = entry
        key = str(row.get('id'))
        if order == 'random':
            digest = hashlib.sha256((identifier + ':' + key).encode()).hexdigest()
            return False, digest, key, ordinal
        if order == 'hits':
            return False, -row.get('_reading',{}).get('hit_count',0), key, ordinal
        if scores is not None:
            score = scores.get(key)
            return score is None, -(score or 0), key, ordinal
        probability = public_probability(row.get('hate_probability'))
        score = 0 if probability is None else -probability if order == 'score_desc' else probability
        return probability is None, score, key, ordinal

    if order == 'source':
        items = [row for index, row in eligible() if offset <= index < end]
    elif end <= 10_000:
        # Only keep the rows up to the requested page in memory.
        items = [row for _, row in heapq.nsmallest(end, eligible(), key=sort_key)[offset:]]
    else:
        temporary = sqlite3.connect('')
        try:
            temporary.execute('CREATE TABLE rows(missing INTEGER, sort_value, id TEXT, ordinal INTEGER, payload TEXT)')
            temporary.executemany(
                'INSERT INTO rows VALUES(?,?,?,?,?)',
                ((*sort_key(entry), json.dumps(entry[1], ensure_ascii=False)) for entry in eligible()),
            )
            items = [json.loads(payload) for (payload,) in temporary.execute(
                'SELECT payload FROM rows ORDER BY missing, sort_value, id, ordinal LIMIT ? OFFSET ?',
                (page_size, offset),
            )]
        finally:
            temporary.close()

    from .reading import display
    return {'total': total, 'items': [display(row) for row in items],
            'page': page, 'source': 'snapshot', 'snapshot_id': identifier}
