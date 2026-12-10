"""Stable unit contract shared by the no-code picker and scaling engine."""
import json
import hashlib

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

def public_document(row):
    # Keep content and research dimensions, omit raw identifying columns.
    fields = ('id','text','platform','created_at','collection','layer1','layer2','layer3','layer4','hate_probability','kind')
    return {key:row[key] for key in fields if key in row}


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
