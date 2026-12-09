"""Unicode word boundaries and Portuguese forms shared by research methods."""
import re
import unicodedata
from functools import lru_cache

WORD = re.compile(r"[^\W_]+(?:['_’-][^\W_]+)*", re.UNICODE)


def clean_terms(raw):
    entries = [raw] if isinstance(raw, str) else raw
    if not isinstance(entries, list) or any(not isinstance(entry, str) for entry in entries):
        raise ValueError('Informe os termos em uma lista de palavras ou expressões.')
    values = (term.strip().casefold() for entry in entries for term in re.split(r'[,;\n]', entry))
    unique = list(dict.fromkeys(term for term in values if term))
    if not unique or len(unique) > 500 or any(len(term) > 200 for term in unique):
        raise ValueError('Informe entre 1 e 500 termos de até 200 caracteres.')
    return unique


def form_normalizer(mode):
    if mode == 'none':
        return str.casefold
    if mode == 'lemma':
        import simplemma
        return lru_cache(maxsize=32768)(lambda word: simplemma.lemmatize(word, lang='pt'))
    if mode == 'stem':
        import snowballstemmer
        return lru_cache(maxsize=32768)(snowballstemmer.stemmer('portuguese').stemWord)
    raise ValueError('Selecione formas originais, lematização ou radical.')


def fold(word, ignore_accents=False):
    word = word.casefold()
    if ignore_accents:
        word = ''.join(ch for ch in unicodedata.normalize('NFD', word) if not unicodedata.combining(ch))
    return word


class TermMatcher:
    """Match whole tokens; optional terminal '*' matches a word prefix."""
    def __init__(self, terms, normalize=str.casefold, wildcard=False):
        self.normalize = normalize
        self.exact = {}
        self.prefixes = []
        for term in terms:
            prefix = wildcard and term.endswith('*')
            if '*' in (term[:-1] if prefix else term):
                raise ValueError('Use o curinga * apenas ao final de uma palavra ou expressão.')
            parts = tuple(normalize(token) for token in WORD.findall(term))
            if not parts:
                raise ValueError('Informe termos com ao menos uma letra ou número.')
            candidate = (term, parts, prefix)
            if prefix and len(parts) == 1:
                self.prefixes.append(candidate)
            else:
                self.exact.setdefault(parts[0], []).append(candidate)

    def find(self, words):
        for start, word in enumerate(words):
            for term, parts, prefix in (*self.exact.get(word, ()), *self.prefixes):
                end = start + len(parts)
                if end > len(words) or tuple(words[start:end-1]) != parts[:-1]:
                    continue
                last = words[end-1]
                if (last.startswith(parts[-1]) if prefix else last == parts[-1]):
                    yield term, start, end
