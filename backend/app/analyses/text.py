"""Explicit, run-local token preparation; source text is never mutated."""
import re

DEFAULT_STOPWORDS = 'a ao aos aquela aquelas aquele aqueles aquilo as até com como da das de dela delas dele deles depois do dos e ela elas ele eles em entre era eram essa essas esse esses esta estas este estes eu foi foram há isso isto já lhe lhes mais mas me mesmo meu meus minha minhas muito na nas não nem no nos nós o os ou para pela pelas pelo pelos por qual quando que quem se sem seu seus sua suas também te tem tendo tenho ter teu teus tua tuas um uma umas uns você vocês user http https www com br'.split()

def tokens(text, stopwords):
    cleaned=re.sub(r'https?://\S+|www\.\S+',' ',str(text or '').lower())
    return [word for word in re.findall(r'[^\W\d_]+', cleaned, re.UNICODE) if len(word) > 1 and word not in stopwords]

def prepare(records, parameters):
    words = parameters.get('stopwords', DEFAULT_STOPWORDS)
    if not isinstance(words, list) or any(not isinstance(w, str) for w in words):
        raise ValueError('Stopwords devem ser uma lista de palavras.')
    return [tokens(r.get('text', ''), set(w.lower() for w in words)) for r in records]
