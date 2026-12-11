import json
import os
from pathlib import Path
import shutil
import subprocess
from collections import defaultdict
from datetime import date, datetime
import math
from .text import tokens,DEFAULT_STOPWORDS
from .units import unit_key

GROUP_FILTERS = ('platform', 'layer2', 'start_date', 'end_date', 'keyword')

def _group_matches(record, group):
    if group.get('platform') and record.get('platform') != group['platform']: return False
    if group.get('layer2'):
        from .descriptive import values
        if group['layer2'] not in values(record.get('layer2')): return False
    stamp = record.get('created_at')
    if group.get('start_date') or group.get('end_date'):
        if not stamp: return False
        from .descriptive import local_day
        day = date.fromisoformat(local_day(stamp))
        if group.get('start_date') and day < date.fromisoformat(group['start_date']): return False
        if group.get('end_date') and day > date.fromisoformat(group['end_date']): return False
    if group.get('keyword') and group['keyword'].casefold() not in str(record.get('text') or '').casefold(): return False
    return True

def _validate_groups(groups):
    if not isinstance(groups, list) or len(groups)>20: raise ValueError('Informe no máximo 20 grupos de referência.')
    seen=set()
    for group in groups:
        if not isinstance(group,dict) or not any(group.get(k) for k in GROUP_FILTERS): raise ValueError('Cada grupo precisa de pelo menos um filtro.')
        if set(group)-set(GROUP_FILTERS)-{'id','position'}: raise ValueError('Filtro de grupo não reconhecido.')
        if not isinstance(group.get('id'),str) or not group['id'] or len(group['id'])>100: raise ValueError('Identificador de grupo inválido.')
        if group['id'] in seen: raise ValueError('Identificadores de grupo repetidos.')
        seen.add(group['id'])
        if not isinstance(group.get('position'),(int,float)) or isinstance(group['position'],bool) or not math.isfinite(group['position']): raise ValueError('Posição de grupo inválida.')
        for field in GROUP_FILTERS:
            if group.get(field) is not None and not isinstance(group[field],str): raise ValueError('Filtro de grupo inválido.')
            if isinstance(group.get(field),str) and len(group[field])>200: raise ValueError('Filtro de grupo muito longo.')
        for field in ('start_date','end_date'):
            if group.get(field): date.fromisoformat(group[field])
        if group.get('start_date') and group.get('end_date') and group['start_date']>group['end_date']: raise ValueError('Período do grupo inválido.')

def reduce_wordfish_vocabulary(groups, limit):
    from collections import Counter

    frequency = Counter(term for terms in groups.values() for term in set(terms))
    ordered = sorted(frequency, key=lambda term: (-frequency[term], term))
    if len(ordered) <= limit:
        return set(ordered)
    if limit < 2:
        raise ValueError('Wordfish excede a capacidade até com dois termos. Reduza o número de unidades.')
    vocabulary = set(ordered[: max(1, 3 * limit // 4)])
    for terms in groups.values():
        candidates = set(terms)
        if len(vocabulary) == limit:
            break
        if not vocabulary.intersection(candidates):
            vocabulary.add(min(candidates, key=lambda term: (-frequency[term], term)))
    for term in ordered:
        if len(vocabulary) == limit:
            break
        vocabulary.add(term)
    return vocabulary


def run(records, method, p):
    executable = shutil.which(os.getenv('RSCRIPT_PATH', 'Rscript'))
    if not executable: raise ValueError('Runtime R/quanteda não disponível para escalonamento.')
    unit = p.get('unit', 'document')
    if unit not in ('document','author'): raise ValueError('Unidade de escalonamento inválida.')
    from .units import public_key, public_parameters
    p = public_parameters(p)
    groups = defaultdict(list)
    words=p.get('stopwords',DEFAULT_STOPWORDS)
    if not isinstance(words,list) or any(not isinstance(w,str) for w in words):raise ValueError('Stopwords devem ser uma lista de palavras.')
    stops=set(w.lower() for w in words)
    reference_groups=p.get('reference_groups',[]) if method=='wordscores' else []
    _validate_groups(reference_groups)
    if reference_groups and unit!='document': raise ValueError('Referências por grupo exigem unidade documento.')
    group_members={group['id']:set() for group in reference_groups}
    for r in records:
        t=tokens(r.get('text',''),stops)
        key = unit_key(r,unit,p.get('unit_identity','legacy_author'))
        if key is None: raise ValueError('Há documentos sem identificador da unidade selecionada.')
        key = public_key(key,unit)
        groups[str(key)].extend(t)
        for group in reference_groups:
            if _group_matches(r,group):group_members[group['id']].add(str(key))
    excluded = {key for key, terms in groups.items() if not terms}
    for key in excluded:
        del groups[key]
    sparse = method == 'wordfish' and p.get('wordfish_solver') == 'sparse'
    sparse_library = None
    if sparse:
        from app.core.config import settings
        sparse_library = settings.wordfish_sparse_r_library
        if not sparse_library:
            raise ValueError('Wordfish esparso não está instalado neste ambiente.')
        if p.get('wordfish_vocabulary_limit') is not None:
            raise ValueError('Wordfish esparso usa o vocabulário integral. Remova o limite de termos.')
    removed_by_vocabulary = set()
    original_vocabulary = None
    term_limit = p.get('wordfish_vocabulary_limit')
    if method == 'wordfish' and term_limit is not None:
        if type(term_limit) is not int or not 2 <= term_limit <= 30_000:
            raise ValueError('Wordfish exige um limite inteiro entre 2 e 30.000 termos.')
        original_vocabulary = len({term for terms in groups.values() for term in terms})
        retained = reduce_wordfish_vocabulary(groups, min(term_limit, 30_000_000 // max(1, len(groups))))
        for key, terms in groups.items():
            groups[key] = [term for term in terms if term in retained]
        removed_by_vocabulary = {key for key, terms in groups.items() if not terms}
        for key in removed_by_vocabulary:
            del groups[key]
    if len(groups) < 3:
        raise ValueError('Escalonamento exige pelo menos três unidades com termos após a preparação.')
    from .quality import vocabulary_diagnostics
    diagnostics = vocabulary_diagnostics(groups)
    diagnostics['empty_units'] = len(excluded)
    diagnostics['short_units'] = sum(len(terms) < 10 for terms in groups.values())
    diagnostics['vocabulary_excluded_units'] = len(removed_by_vocabulary)
    conflicts = set()
    references = p.get('references', {})
    if method == 'wordscores':
        if not isinstance(references,dict): raise ValueError('Referências inválidas.')
        if excluded.intersection(map(str, references)):
            raise ValueError('Referência sem termos após a preparação. Selecione outro texto ou revise as palavras ignoradas.')
        if any(str(key) not in groups for key in references): raise ValueError('Referência fora do corpus.')
        references = {str(k): float(v) for k,v in references.items()}
        if not all(math.isfinite(v) for v in references.values()): raise ValueError('Posições de referência devem ser finitas.')
        for group in reference_groups:
            members=group_members[group['id']] - excluded
            if not members: raise ValueError('Grupo de referência sem documentos no recorte preservado.')
            for key in members:
                if key in references and references[key] != float(group['position']):
                    conflicts.add(key)
                references.setdefault(key, float(group['position']))
        if conflicts and p.get('exclude_conflicting_references') is not True:
            raise ValueError('Grupos de referência com posições conflitantes para o mesmo documento.')
        for key in conflicts:
            del references[key]
        if len(references)<2 or len(set(references.values()))<2: raise ValueError('Informe pelo menos duas referências com posições distintas.')
    direction = p.get('direction')
    if method == 'wordfish' and isinstance(direction, list) and excluded.intersection(map(str, direction)):
        raise ValueError('Wordfish tem uma referência sem termos. Troque a referência ou use orientação automática.')
    if method == 'wordfish' and direction and (not isinstance(direction,list) or len(direction)!=2 or direction[0]==direction[1] or any(str(k) not in groups for k in direction)):
        raise ValueError('Selecione dois textos distintos do recorte para orientar a escala, ou deixe a orientação automática.')
    if method == 'wordfish' and not sparse:
        cells = len(groups) * diagnostics['vocabulary_terms']
        # quanteda's fit uses dense working matrices in addition to the input.
        if cells > 30_000_000:
            raise ValueError(
                f"Wordfish requer uma matriz de {len(groups):,} unidades × "
                f"{diagnostics['vocabulary_terms']:,} termos neste recorte. "
                "A capacidade de ajuste é de até 30 milhões de células. "
                "Refine o recorte ou agrupe por autor para reduzir o número de unidades."
            )
    payload = {'method':method, 'units':list(groups), 'texts':[' '.join(v) for v in groups.values()], 'references':references, 'direction':direction, 'seed':int(p.get('seed',42))}
    if sparse:
        payload.update(sparse=True, sparse_library=sparse_library)
    completed = subprocess.run([executable, str(Path(__file__).with_suffix('.R'))], input=json.dumps(payload), text=True, encoding='utf-8', capture_output=True, timeout=1800, check=False)
    if completed.returncode: raise ValueError('quanteda não concluiu o ajuste. Verifique vocabulário, referências e dependências do runtime R.')
    result = json.loads(completed.stdout)
    from .quality import scaling_quality
    quality=scaling_quality(result,groups)
    if quality['status']=='invalid':
        issues = ' '.join(quality['issues'])
        raise ValueError(
            f"Escalonamento não produziu posições finitas para todas as unidades esperadas. {issues} "
            f"Diagnóstico: {diagnostics['units']} unidades, {diagnostics['vocabulary_terms']} termos e "
            f"{diagnostics['vocabulary_components']} componentes de vocabulário. "
            "Revise o vocabulário, o recorte e a orientação."
        )
    result['integrity']=quality
    if method == 'wordfish':
        result['solver'] = 'quanteda_sparse' if sparse else 'quanteda_dense'
    result['vocabulary_diagnostics']=diagnostics
    result['unit'] = unit
    result['unit_identity'] = p.get('unit_identity','legacy_author')
    for position in result.get('positions',[]):
        position['label']=str(position.get('unit')) if unit=='author' else 'ID '+str(position.get('unit'))
    result['references'] = references
    if reference_groups:
        result['reference_groups']=[{**group,'document_count':len(group_members[group['id']] - excluded), 'excluded_empty_units':len(group_members[group['id']] & excluded),
                                     'calibration_units':len(group_members[group['id']] - excluded - conflicts)} for group in reference_groups]
    result['direction'] = direction
    result['notes'] = ['Escalas não recebem interpretações políticas automáticas. Wordscores usa previsão não reescalonada; O sinal da escala Wordfish depende da orientação; ele pode ser invertido para a leitura.']
    if excluded:
        result['notes'].append(f'{len(excluded)} unidades sem termos após a preparação foram excluídas da estimação.')
    if sparse:
        result['notes'].append('Wordfish esparso de Poisson com vocabulário integral e semente registrada. Validação numérica não mede validade científica.')
    if conflicts:
        result['notes'].append(f'{len(conflicts)} unidades com posições conflitantes ficaram fora da calibração e permaneceram elegíveis para receber uma posição.')
        result['vocabulary_diagnostics']['conflicting_references'] = len(conflicts)
    if original_vocabulary is not None:
        result['notes'].append(f"Wordfish com vocabulário reduzido por frequência documental e cobertura: {diagnostics['vocabulary_terms']} de {original_vocabulary} termos; {len(removed_by_vocabulary)} unidades ficaram sem termos retidos.")
        result['vocabulary_diagnostics']['original_vocabulary_terms'] = original_vocabulary
    if diagnostics['short_units']:
        result['notes'].append(f"{diagnostics['short_units']} unidades com menos de 10 termos foram estimadas. Interprete as posições com cautela.")
    if unit=='author':result['notes'].append('Autores são agrupados pelo nome armazenado. Homônimos podem ser unidos; variantes podem separar uma pessoa. Novas análises também distinguem plataformas.')
    return result
