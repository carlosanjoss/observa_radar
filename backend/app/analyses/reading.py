"""Reapply the recorded method to preserved texts before pagination."""
from collections import Counter
import re
from .matching import WORD, TermMatcher, fold
from .dictionary import specifications, memberships
from .units import public_document


def reader(run, term='', dictionary='', pair=''):
    p = run.parameters or {}
    result = run.result or {}
    method = run.analysis_type
    normalize = lambda word: fold(word, p.get('ignore_accents', False))
    vocab = set()
    if method == 'dictionary':
        specs = [(name, entries) for name, entries in specifications(p) if not dictionary or name == dictionary]
        terms = {t for _, entries in specs for t in entries if not term or t == term}
        matcher = TermMatcher(terms, normalize, wildcard=True)
    elif method == 'concordance':
        from .concordance import options, search_form
        normalize = search_form(p)
        matcher = TermMatcher([v for v in (result.get('target_terms') or options(p)[0]) if not term or v == term], normalize)
    elif method == 'lexical':
        from .lexical import tokenizer
        prepare = tokenizer(p)
        vocab = {v['term'] for v in result.get('terms', [])}
        sought = prepare(term) if term else []
        partner = prepare(pair) if pair else []
    elif method in ('lda','bertopic'):
        assignments = {str(a['document_id']): a for a in result.get('assignments', []) if a['topic_id'] != -1}

    def inspect(row):
        text = str(row.get('text') or '')
        if method in ('lda','bertopic'):
            a = assignments.get(str(row['id']))
            return {'topic_score':a.get('score'), 'topic_id':a['topic_id']} if a else None
        if method == 'lexical':
            words = prepare(text)
            hits = Counter(w for w in words if w in (sought or vocab))
            if not hits or (term and (not sought or not all(w in hits for w in sought))):
                return None
            if pair:
                if not partner or not sought:return None
                distance = int(p.get('window',5))
                if not any(partner[0] in words[max(0,i-distance):i]+words[i+1:i+distance+1] for i,w in enumerate(words) if w == sought[0]):
                    return None
                hits[partner[0]]=words.count(partner[0])
            highlights = {w for w in re.findall(r'[^\W\d_]+',text) if any(v in hits for v in prepare(w))} if term else set()
            return {'highlights':sorted(highlights),'hit_count':sum(hits.values())}
        if method not in ('dictionary','concordance'):
            return {}
        spans = list(WORD.finditer(text))
        matches = list(matcher.find([normalize(s.group()) for s in spans]))
        if not matches:
            return None
        info = {'hit_count':len(matches), 'highlights':list(dict.fromkeys(
            text[spans[start].start():spans[end-1].end()] for _,start,end in matches))}
        if method == 'dictionary':
            found = {t for t,_,_ in matches}
            info['dictionaries'] = [name for name, entries in specs if found.intersection(entries)]
            info['groups'] = sorted(memberships(row, p.get('dimension','platform'),p.get('date_timezone')))
        return info
    return inspect


def display(row):
    item = public_document(row)
    if '_reading' in row:
        from .units import public_text
        info = dict(row['_reading'])
        if 'highlights' in info:
            info['highlights'] = [public_text(v) for v in info['highlights'] if v in item.get('text','')]
        item.update(info)
    return item
