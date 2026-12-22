"""Complete keyword-in-context counts with original text offsets."""
from collections import Counter
from math import log2
from .matching import fold, WORD, TermMatcher, clean_terms, form_normalizer
from .text import DEFAULT_STOPWORDS


def options(parameters):
    terms = clean_terms(parameters.get('target_terms') or parameters.get('target_term') or '')
    window = int(parameters.get('window', 5))
    maximum = int(parameters.get('max_examples', 50))
    neighbors = int(parameters.get('max_collocates', 30))
    if not 1 <= window <= 50 or not 1 <= maximum <= 500 or not 1 <= neighbors <= 500:
        raise ValueError('Limites inválidos: janela de 1 a 50 palavras e até 500 exemplos ou colocações.')
    return terms, window, maximum, neighbors


def search_form(parameters):
    base = form_normalizer('lemma' if parameters.get('include_variants') else 'none')
    return lambda word: fold(base(word.casefold()), parameters.get('ignore_accents', False))


class OccurrenceSummary:
    def __init__(self, timezone):
        self.timezone = timezone or 'America/Sao_Paulo'
        self.groups = {key:Counter() for key in ('forms','day','platform','layer2')}

    def add(self, item):
        from .descriptive import local_day
        from .units import public_occurrence
        term = public_occurrence(item)['term']
        form = ' '.join(WORD.findall(term.casefold()))
        self.groups['forms'][form or 'Não informado'] += 1
        try:
            day = local_day(item.get('created_at'), self.timezone)
        except ValueError:
            day = None
        self.groups['day'][day or 'Sem data'] += 1
        self.groups['platform'][item.get('platform') or 'Não informado'] += 1
        labels = item.get('layer2') or ['Não informado']
        self.groups['layer2'].update(set(labels if isinstance(labels,list) else [labels]))


def concordance(records, parameters, save=None, progress=None):
    terms, window, maximum, neighbors = options(parameters)
    normalize = search_form(parameters)
    canonical = {}
    for term in terms:
        canonical.setdefault(tuple(normalize(t) for t in WORD.findall(term)),term)
    terms = list(canonical.values())
    matcher = TermMatcher(terms, normalize)
    ignored = {normalize(str(word).casefold()) for word in [*parameters.get('stopwords', DEFAULT_STOPWORDS), 'user', 'url']}
    ignored.update(normalize(part) for term in terms for part in WORD.findall(term))
    document_frequency, near_documents, counts = Counter(), Counter(), Counter()
    categories = set()
    platforms, examples = set(), []
    summary = OccurrenceSummary(parameters.get('date_timezone'))
    total = target_documents = documents = 0
    for documents, row in enumerate(records, 1):
        text = str(row.get('text') or '')
        spans = list(WORD.finditer(text))
        terms_original = [span.group().casefold() for span in spans]
        words = [normalize(word) for word in terms_original]
        document_frequency.update(set(terms_original))
        found = False
        near = set()
        for matched, start, end in matcher.find(words):
            low, high = max(0, start-window), min(len(spans), end+window)
            labels = row.get('layer2') or []
            labels = labels if isinstance(labels, list) else [labels]
            categories.update(map(str, labels))
            item = {
                'layer3':row.get('layer3'), 'layer2': labels, 'matched': matched,
                'left': text[spans[low].start():spans[start].start()].strip(),
                'term': text[spans[start].start():spans[end-1].end()],
                'right': text[spans[end-1].end():spans[high-1].end()].strip(),
                'document_id': str(row.get('id') or ''), 'platform': row.get('platform'),
                'created_at': str(row['created_at']) if row.get('created_at') else None,
                'left_neighbor': terms_original[start-1] if start else '',
                'right_neighbor': terms_original[end] if end < len(words) else '',
            }
            summary.add(item)
            total += 1
            found = True
            if row.get('platform'):
                platforms.add(row['platform'])
            if save:
                save(total, item)
            if len(examples) < maximum:
                examples.append(item)
            for index in (*range(low,start), *range(end,high)):
                if words[index] not in ignored:
                    neighbor = terms_original[index]
                    counts[neighbor] += 1
                    near.add(neighbor)
        near_documents.update(near)
        target_documents += found
        if progress and documents % 1000 == 0:
            progress('Contando ocorrências e colocações', 65, {'processed_documents': documents, 'phase':'concordance'})
    collocates = [
        {'term': term, 'frequency': count, 'logdice': round(14 + log2(2 * near_documents[term] /
                        (target_documents + document_frequency[term])), 4)}
        for term, count in counts.items()
    ]
    collocates.sort(key=lambda item: (-item['frequency'], -item['logdice'], item['term']))
    return {
        'analysis_type':'concordance', 'target_term':'; '.join(terms), 'target_terms': terms,
        'total_matches':total, 'total_documents':documents, 'documents_with_target':target_documents,
        'occurrence_summary':summary.groups, 'window':window, 'examples':examples, 'collocates':collocates[:neighbors],
        'categories': sorted(categories), 'platforms': sorted(platforms), 'indexed_occurrences':save is not None,
        'notes':[f'{total:,} ocorrências em {target_documents:,} textos.'.replace(',', '.'),
                 f'Cada ocorrência mostra até {window} palavras de cada lado; a lista de ignoradas só afeta as colocações.',
                 'Frequência conta vizinhos na janela. O logDice por documentos usa 14 + log₂(2 × textos com vizinhança / (textos com alvo + textos com vizinho)).'],
    }
