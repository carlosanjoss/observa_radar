"""Structural validity is independent from scientific interpretation or job status."""
import math

def scaling_quality(result,expected_units=None):
    rows=result.get('positions')
    if not isinstance(rows,list):rows=[]
    numeric=lambda value:type(value) in (int,float) and math.isfinite(value)
    finite=sum(isinstance(row,dict) and numeric(row.get('position')) for row in rows)
    identifiers=[str(row['unit']) for row in rows if isinstance(row,dict) and row.get('unit') is not None]
    issues=[]
    if not rows:issues.append('Nenhuma posição foi produzida.')
    if finite<len(rows):issues.append(f'{len(rows)-finite} de {len(rows)} posições estão ausentes ou não são finitas.')
    if len(identifiers)!=len(rows) or len(set(identifiers))!=len(rows):issues.append('As unidades das posições estão ausentes ou duplicadas.')
    if expected_units is not None and set(identifiers)!=set(map(str,expected_units)):issues.append('As posições não correspondem a todas as unidades do corpus.')
    return {'status':'invalid' if issues else 'valid','scope':'Integridade numérica e identificação das unidades; não valida interpretação científica.','total_positions':len(rows),'finite_positions':finite,'issues':issues}

def result_quality(method,result):
    return scaling_quality(result or {}) if method in ('wordscores','wordfish') else None

def vocabulary_diagnostics(groups):
    parents={key:key for key in groups};owners={};shared=set()
    def root(key):
        while parents[key]!=key:
            parents[key]=parents[parents[key]];key=parents[key]
        return key
    for key,terms in groups.items():
        for term in set(terms):
            if term in owners:
                shared.add(term);a=root(key);b=root(owners[term]);parents[a]=b
            else:owners[term]=key
    return {'units':len(groups),'vocabulary_terms':len(owners),'shared_terms':len(shared),'empty_units':sum(not terms for terms in groups.values()),'vocabulary_components':len({root(key) for key in groups})}
