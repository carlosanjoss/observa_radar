"""Stable unit contract shared by the no-code picker and scaling engine."""
import json
import hashlib
import re
import math

def author_key(platform,author):
    if not platform or not author or not str(author).strip():return None
    value = json.dumps([str(platform), str(author)], ensure_ascii=False, separators=(',',':'))
    return 'ID ' + hashlib.sha256(value.encode()).hexdigest()[:20]

def unit_key(record,unit,identity='legacy_author'):
    if unit=='document':return str(record['id']) if record.get('id') is not None else None
    if identity=='platform_author':return author_key(record.get('platform'),record.get('author'))
    return str(record['author']) if record.get('author') is not None else None

def public_key(key, unit):
    key = str(key)
    if unit != 'author' or (key.startswith('ID ') and len(key)==23 and all(ch in '0123456789abcdef' for ch in key[3:])):
        return key
    try:
        parts = json.loads(key)
        if isinstance(parts,list) and len(parts)==2:
            return author_key(*parts)
    except (ValueError,TypeError):
        pass
    return 'ID ' + hashlib.sha256(key.encode()).hexdigest()[:20]


def public_parameters(parameters):
    p = dict(parameters or {})
    unit = p.get('unit','document')
    if 'references' in p:
        p['references'] = {public_key(k,unit):v for k,v in p['references'].items()}
    if 'reference_lengths' in p:
        p['reference_lengths'] = {public_key(k,unit):v for k,v in p['reference_lengths'].items()}
    if 'direction' in p and p['direction']:
        p['direction'] = [public_key(k,unit) for k in p['direction']]
    p.pop('reference_labels', None)
    return p


def public_result(result):
    if not result:
        return result
    data = public_parameters(result)
    unit=data.get('unit','document')
    data['positions']=[{**row,'unit':public_key(row['unit'],unit),'label':public_key(row['unit'],unit) if unit=='author' else 'ID '+str(row['unit'])} for row in data.get('positions',[])]
    if data.get('provenance'):
        provenance = dict(data['provenance'])
        provenance['parameters'] = public_parameters(provenance.get('parameters'))
        data['provenance'] = provenance
    return data

HANDLE = re.compile(r"(?<![\w@])@[\w]+(?:[.-][\w]+)*")
PROFILE = re.compile(r"https?://(?:www\.)?(?:(?:x|twitter|instagram|threads|tiktok)\.com|youtube\.com)/@?[A-Za-z0-9_.-]+(?=[\s/?#]|$)", re.IGNORECASE)


def public_text(value):
    if not isinstance(value, str):
        return value
    return HANDLE.sub('[perfil oculto]', PROFILE.sub('[perfil oculto]', value))


def text_preview(text, limit=300):
    displayed = public_text(str(text or '')).strip()
    if len(displayed) <= limit:
        return displayed
    if displayed[limit].isspace():
        return displayed[:limit].rstrip() + '…'
    words = displayed[:limit].split()
    if len(words) > 1:
        return ' '.join(words[:-1]) + '…'
    return 'Prévia abreviada por conter um termo muito longo.'


def public_occurrence(row):
    fields = ('layer3', 'layer2', 'matched', 'left', 'term', 'right', 'document_id', 'platform', 'created_at', 'left_neighbor', 'right_neighbor')
    display = {field: row[field] for field in fields if field in row}
    for field in ('left', 'term', 'right', 'left_neighbor', 'right_neighbor'):
        if field in display:
            display[field] = public_text(display[field])
    if str(row.get('left') or '').endswith('@') and row.get('term'):
        display['left'] = display['left'][:-1]
        display['term'] = '[perfil oculto]'
    return display


def public_probability(value):
    if isinstance(value, bool):
        return None
    try:
        score = float(value)
    except (TypeError, ValueError, OverflowError):
        return None
    return score if math.isfinite(score) and 0 <= score <= 1 else None


def public_document(row):
    # Keep content and research dimensions, omit raw identifying columns.
    fields = ('id','text','platform','created_at','collection','layer1','layer2','layer3','layer4','hate_probability','kind')
    public = {key:row[key] for key in fields if key in row}
    if 'text' in public:
        public['text'] = public_text(public['text'])
    if 'hate_probability' in public:
        public['hate_probability'] = public_probability(public['hate_probability'])
    return public


def public_network(result):
    if not result:
        return result
    def code(raw):
        return 'ID ' + hashlib.sha256(str(raw).encode()).hexdigest()[:20]
    data = dict(result)
    metrics = ('platform','identity_basis','in_degree','out_degree','weighted_degree')
    data['nodes']=[{**{field:node[field] for field in metrics if field in node},
                    'id':code(node['id']),'label':code(node['id'])} for node in result.get('nodes',[])]
    data['edges']=[{**edge,'source':code(edge['source']),'target':code(edge['target'])} for edge in result.get('edges',[])]
    if result.get('identity_audit'):
        audit = dict(result['identity_audit'])
        audit['shared_labels']=[{'platform':r.get('platform'),'actor_ids':[code(v) for v in r.get('actor_ids',[])]} for r in audit.get('shared_labels',[])]
        data['identity_audit']=audit
    return data
