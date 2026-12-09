"""Exact descriptive aggregation over preserved batches, without materializing texts."""
from collections import Counter
from itertools import product
import sqlite3
from .descriptive import DIMENSIONS,values,local_day

def describe(batches,p,checkpoint):
    db=sqlite3.connect('')
    try:return aggregate(batches,p,checkpoint,db)
    finally:db.close()

def aggregate(batches,p,checkpoint,db):
    period=p.get('period','month')
    if period not in ('day','month','year'):raise ValueError('Período inválido.')
    size={'day':10,'month':7,'year':4}[period]
    dims=p.get('cross_dimensions',['platform','layer1'])
    if not isinstance(dims,list) or (dims and (len(dims)!=2 or dims[0]==dims[1])) or any(d not in DIMENSIONS for d in dims):raise ValueError('Selecione duas dimensões válidas.')
    counts={d:Counter() for d in sorted(DIMENSIONS)};temporal=Counter();cross=Counter();total=0
    db.executescript('CREATE TABLE counts(dimension TEXT,value TEXT,n INTEGER,PRIMARY KEY(dimension,value)); CREATE TABLE temporal(period TEXT PRIMARY KEY,n INTEGER); CREATE TABLE cross_counts(a TEXT,b TEXT,n INTEGER,PRIMARY KEY(a,b));')
    db.execute('CREATE TABLE series(period TEXT,dimension TEXT,value TEXT,n INTEGER,PRIMARY KEY(period,dimension,value))')
    timezone = p.get('date_timezone') or 'America/Sao_Paulo'
    split = Counter()
    for batch in batches:
        checkpoint('Agregando lotes',50,{'processed_documents':total,'phase':'descriptive'})
        for row in batch:
            total+=1
            for dimension,counter in counts.items():counter.update(values(row.get(dimension)))
            when=row.get('created_at') or row.get('date')

            if when:
                key = local_day(when, timezone)[:size]
                temporal[key] += 1
                for dimension in ('platform', 'layer2', 'layer3'):
                    if dimension in row:
                        split.update((key, dimension, v) for v in values(row[dimension]))
            if dims:
                cross.update(product(values(row.get(dims[0])),values(row.get(dims[1]))))
        db.executemany('INSERT INTO series VALUES(?,?,?,?) ON CONFLICT(period,dimension,value) DO UPDATE SET n=n+excluded.n', ((*key,n) for key,n in split.items()))
        split.clear()
        db.executemany('INSERT INTO counts VALUES(?,?,?) ON CONFLICT(dimension,value) DO UPDATE SET n=n+excluded.n',((d,v,n) for d,c in counts.items() for v,n in c.items()))
        db.executemany('INSERT INTO temporal VALUES(?,?) ON CONFLICT(period) DO UPDATE SET n=n+excluded.n',temporal.items())
        db.executemany('INSERT INTO cross_counts VALUES(?,?,?) ON CONFLICT(a,b) DO UPDATE SET n=n+excluded.n',((a,b,n) for (a,b),n in cross.items()))
        db.commit()
        for c in counts.values():c.clear()
        temporal.clear();cross.clear()
    counts={d:dict(db.execute('SELECT value,n FROM counts WHERE dimension=?',(d,))) for d in sorted(DIMENSIONS)}
    temporal=dict(db.execute('SELECT period,n FROM temporal'))
    cross={(a,b):n for a,b,n in db.execute('SELECT a,b,n FROM cross_counts')}
    if not total:raise ValueError('O corpus selecionado está vazio.')
    return {'date_timezone':timezone,'time_breakdown':[{'period':k,'dimension':d,'value':v,'count':n} for k,d,v,n in db.execute('SELECT period,dimension,value,n FROM series ORDER BY period,dimension,value')],'total':total,'counts':{d:dict(c) for d,c in counts.items()},'time_series':[{'period':k,'count':v} for k,v in sorted(temporal.items())],'cross_dimensions':dims,'contingency':[{'row':a,'column':b,'count':c} for (a,b),c in sorted(cross.items())], 'notes':['Campos multirrótulo contam cada rótulo presente; somas podem exceder o total de documentos.','Contagens não estabelecem causalidade.','Agregação exata em lotes sobre corpus preservado; nenhum documento amostrado.']}
