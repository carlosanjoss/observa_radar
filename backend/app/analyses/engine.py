"""Analysis dispatch. No pipeline classifier is trained or rerun here."""
import hashlib
import json
import importlib.metadata
from . import descriptive, lexical, network
from .text import DEFAULT_STOPWORDS
from .concordance import concordance
from .dictionary import dictionary
from .contrast import contrast

def run_analysis(records, analysis_type, parameters, metadata=None,progress=None, contrast_records=None):
    if not records: raise ValueError('O corpus selecionado está vazio.')
    p = dict(parameters)
    p.setdefault('stopwords', list(DEFAULT_STOPWORDS))
    defaults = {
        'descriptive': {'period':'month','cross_dimensions':['platform','layer1']},
        'lexical': {'max_terms':100,'min_frequency':2,'window':5},
        'lda': {'n_topics':10,'max_iter':20,'seed':42,'top_n':10,'max_features':10000},
        'bertopic': {'min_topic_size':10,'seed':42,'top_n':10,'max_features':10000},
        'wordscores': {'unit':'document','seed':42},
        'wordfish': {'unit':'document','seed':42},
        'concordance': {'target_term':'','window':5,'max_examples':50,'max_collocates':30},
        'dictionary': {'dictionary_name':'','terms':[],'dimension':'platform'},
        'contrast': {'label_a':'Recorte A','label_b':'Recorte B','top_n':30},
    }
    for key,value in defaults.get(analysis_type,{}).items(): p.setdefault(key,value)
    if analysis_type == 'descriptive': result = descriptive.run(records, p)
    elif analysis_type == 'lexical': result = lexical.run(records, p,progress)
    elif analysis_type == 'network': result = network.run(records, p,progress)
    elif analysis_type in ('lda', 'bertopic'):
        from .topics import run
        result = run(records, analysis_type, p,progress)
    elif analysis_type in ('wordscores', 'wordfish'):
        from .scaling import run
        result = run(records, analysis_type, p)
    elif analysis_type in ('sentiment', 'entities', 'ner'):
        from .providers import run
        result = run(records, analysis_type, p)
    elif analysis_type == 'concordance': result = concordance(records, p)
    elif analysis_type == 'dictionary': result = dictionary(records, p)
    elif analysis_type == 'contrast':
        if contrast_records is None: raise ValueError('Contraste requer o segundo recorte (records_b).')
        result = contrast(records, contrast_records, p)
    else: raise ValueError('Método analítico não suportado.')
    if result.get('topics'):
        from .topic_quality import diagnostics
        result['topic_diagnostics']=diagnostics(result['topics'],len(records))
    versions = {}
    for package in ('numpy','scikit-learn','bertopic','transformers','networkx'):
        try: versions[package] = importlib.metadata.version(package)
        except importlib.metadata.PackageNotFoundError: pass
    digest = hashlib.sha256()
    for record in records: digest.update(json.dumps(record, sort_keys=True, default=str, ensure_ascii=False).encode()); digest.update(b'\n')
    result['provenance'] = {'algorithm': analysis_type, 'parameters': p, 'document_count': len(records), 'corpus_sha256': digest.hexdigest(), 'metadata': metadata or {}, 'versions': versions}
    return result
