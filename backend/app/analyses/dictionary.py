"""Dictionary occurrences, document prevalence and overlapping memberships."""
from collections import Counter
from .matching import WORD, TermMatcher, clean_terms, fold

DIMENSIONS = ('', 'platform', 'layer1', 'layer2', 'layer3', 'layer4', 'collection')


def specifications(parameters):
    raw = parameters.get('dictionaries')
    if raw is None:
        raw = [{'name':parameters.get('dictionary_name') or 'Dicionário sem nome', 'terms':parameters.get('terms', [])}]
    if not isinstance(raw, list) or not 1 <= len(raw) <= 20:
        raise ValueError('Informe de 1 a 20 dicionários.')
    result = []
    names = set()
    for entry in raw:
        if not isinstance(entry, dict):
            raise ValueError('Informe nome e termos para cada dicionário.')
        name = str(entry.get('name') or '').strip()
        if not name or len(name) > 150 or name.casefold() in names:
            raise ValueError('Informe nomes distintos de até 150 caracteres para os dicionários.')
        names.add(name.casefold())
        result.append((name, clean_terms(entry.get('terms'))))
    return result


def dictionary(records, parameters):
    dimension = parameters.get('dimension', 'platform')
    if dimension not in DIMENSIONS:
        raise ValueError('Selecione uma dimensão disponível para agrupar o dicionário.')
    specs = specifications(parameters)
    terms = list(dict.fromkeys(term for _, entries in specs for term in entries))
    normalize = lambda word: fold(word, parameters.get('ignore_accents', False))
    matcher = TermMatcher(terms, normalize, wildcard=True)
    occurrences, documents_with = Counter(), Counter()
    group_docs, group_counts, group_with = Counter(), Counter(), Counter()
    dictionary_docs, dictionary_group_docs = Counter(), Counter()
    overlap = False
    documents = 0
    for documents, row in enumerate(records, 1):
        words = [normalize(word) for word in WORD.findall(str(row.get('text') or ''))]
        hits = Counter(term for term, _, _ in matcher.find(words))
        values = row.get(dimension)
        groups = set(str(value) for value in (values if isinstance(values,list) else [values])
                     if value is not None and value != '') or ({'Não informado'} if dimension else {'Todo o recorte'})
        overlap |= len(groups) > 1
        group_docs.update(groups)
        occurrences.update(hits)
        documents_with.update(hits.keys())
        for term, count in hits.items():
            for group in groups:
                group_counts[group, term] += count
                group_with[group, term] += 1
        for name, entries in specs:
            if any(term in hits for term in entries):
                dictionary_docs[name] += 1
                dictionary_group_docs.update((name, group) for group in groups)
    outputs = []
    for name, entries in specs:
        results, summary = [], []
        for term in entries:
            per_group = [{'dimension_value': group, 'count': group_counts[group,term],
                          'documents_with_term': group_with[group,term], 'total_documents':size,
                          'frequency':group_with[group,term]/size}
                         for group,size in sorted(group_docs.items())]
            results.append({'term':term, 'total_count':occurrences[term],
                            'documents_with_term':documents_with[term], 'by_dimension':per_group})
        for group,size in sorted(group_docs.items()):
            with_terms = dictionary_group_docs[name, group]
            summary.append({'dimension_value':group, 'total_terms_found':sum(group_counts[group,term] for term in entries),
                            'total_documents':size,'documents_with_term':with_terms,'frequency':with_terms/size})
        outputs.append({'dictionary_name':name,'terms':entries,'results':results,'dimension':dimension,
                        'dimension_summary':summary,'total_documents':documents,'documents_with_term':dictionary_docs[name],
                        'matched_term_count':sum(bool(occurrences[term]) for term in entries)})
    notes = ['Ocorrências contam repetições; prevalência é a proporção de textos do grupo com ao menos uma ocorrência.',
             'Palavras e expressões são buscadas como tokens inteiros, sem distinguir maiúsculas. Um * final aceita prefixos.',
             'Acentos são ignorados.' if parameters.get('ignore_accents') else 'Acentos são preservados.']
    if overlap:
        notes.append('Grupos sobrepostos: um texto com vários rótulos é contado em cada categoria. O total do corpus conta cada texto uma vez.')
    if not any(item['matched_term_count'] for item in outputs):
        notes.append('Nenhum termo ocorreu no recorte. Confira a grafia, os acentos e os separadores.')
    return {**outputs[0],'analysis_type':'dictionary','dictionaries':outputs,'overlapping_groups':overlap,'notes':notes}
