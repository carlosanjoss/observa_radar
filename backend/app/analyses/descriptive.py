from collections import Counter
from datetime import datetime
from zoneinfo import ZoneInfo

DIMENSIONS = {'platform', 'layer1', 'layer2', 'layer3', 'layer4', 'collection'}

def values(value):
    if value is None: return ['(ausente)']
    if isinstance(value, list): return list(dict.fromkeys(str(v) for v in value)) or ['(ausente)']
    return [str(value)]

def local_day(value, timezone='America/Sao_Paulo'):
    if not value:
        return ''
    stamp = value if isinstance(value, datetime) else datetime.fromisoformat(str(value).replace('Z', '+00:00'))
    if stamp.tzinfo:
        stamp = stamp.astimezone(ZoneInfo(timezone))
    return stamp.date().isoformat()


def run(records, p):
    from .streaming import describe
    return describe([records], p, lambda *_: None)
