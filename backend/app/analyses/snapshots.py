"""Immutable, compressed corpus batches in the application database."""
import gzip,json,hashlib,sqlite3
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

def documents(db,run,page,page_size,dimension=None,value='',ids=None,order='source'):
    identifier=snapshot_id(db,run)
    if not identifier:return None
    total=0;items=[];wanted=set(map(str,ids)) if ids is not None else None
    from .descriptive import local_day
    timezone = (run.result or {}).get('date_timezone')
    legacy_period = getattr(run,'analysis_type',None)=='descriptive' and not timezone
    sortable=order!='source'
    temporary=sqlite3.connect('') if sortable else None
    if temporary:temporary.execute('CREATE TABLE rows(score REAL,random_key TEXT,id TEXT,payload TEXT)')
    try:
        for batch in batches(db,identifier):
            for row in batch:
                if wanted is not None and str(row.get('id')) not in wanted:continue
                if dimension=='keyword' and value.casefold() not in str(row.get('text') or '').casefold():continue
                if dimension=='period':
                    raw=row.get('created_at') or row.get('date')
                    day=str(raw or '') if legacy_period else local_day(raw,timezone or 'America/Sao_Paulo')
                    if not day.startswith(value): continue
                if dimension and dimension not in ('keyword','period'):
                    values=row.get(dimension);values=values if isinstance(values,list) else [values]
                    if value.casefold() not in [str(v).casefold() for v in values]:continue
                if sortable:
                    score=row.get('hate_probability')
                    try:score=float(score) if score is not None else None
                    except (TypeError,ValueError):score=None
                    key=hashlib.sha256((identifier+':'+str(row.get('id'))).encode()).hexdigest()
                    temporary.execute('INSERT INTO rows VALUES(?,?,?,?)',(score,key,str(row.get('id')),json.dumps(row,ensure_ascii=False,default=str)))
                elif (page-1)*page_size<=total<page*page_size:items.append(row)
                total+=1
        if sortable:
            clause={'score_desc':'score IS NULL, score DESC, id','score_asc':'score IS NULL, score ASC, id','random':'random_key, id'}[order]
            items=[json.loads(payload) for (payload,) in temporary.execute(f'SELECT payload FROM rows ORDER BY {clause} LIMIT ? OFFSET ?',(page_size,(page-1)*page_size))]
    finally:
        if temporary:temporary.close()
    from .units import public_document
    return {'total':total,'items':[public_document(r) for r in items],'page':page,'source':'snapshot','snapshot_id':identifier}
