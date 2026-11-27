from collections import Counter
from itertools import product

DIMENSIONS = {'platform', 'layer1', 'layer2', 'layer3', 'layer4', 'collection'}

def values(value):
    if value is None: return ['(ausente)']
    if isinstance(value, list): return list(dict.fromkeys(str(v) for v in value)) or ['(ausente)']
    return [str(value)]

def run(records, p):
    counts = {d: Counter(v for r in records for v in values(r.get(d))) for d in sorted(DIMENSIONS)}
    period = p.get('period', 'month')
    if period not in ('day', 'month', 'year'): raise ValueError('Período inválido.')
    n = {'day': 10, 'month': 7, 'year': 4}[period]
    temporal = Counter(str(r.get('created_at') or r.get('date'))[:n] for r in records if r.get('created_at') or r.get('date'))
    dims = p.get('cross_dimensions', ['platform', 'layer1'])
    if not isinstance(dims, list) or len(dims) != 2 or any(d not in DIMENSIONS for d in dims): raise ValueError('Selecione duas dimensões válidas.')
    cross = Counter(pair for r in records for pair in product(values(r.get(dims[0])), values(r.get(dims[1]))))
    return {'total': len(records), 'counts': {d: dict(c) for d,c in counts.items()}, 'time_series': [{'period': k, 'count': v} for k,v in sorted(temporal.items())], 'cross_dimensions': dims, 'contingency': [{'row': a, 'column': b, 'count': c} for (a,b),c in sorted(cross.items())], 'notes': ['Campos multirrótulo contam cada rótulo presente; somas podem exceder o total de documentos.', 'Contagens não estabelecem causalidade.']}
