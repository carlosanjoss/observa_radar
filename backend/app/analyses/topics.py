import os
from collections import Counter
from .text import tokens,DEFAULT_STOPWORDS

def run(records, method, p,progress=None):
    import numpy as np
    from sklearn.feature_extraction.text import CountVectorizer
    report=progress or (lambda *_:None)
    words=p.get('stopwords',DEFAULT_STOPWORDS)
    if not isinstance(words,list) or any(not isinstance(w,str) for w in words):raise ValueError('Stopwords devem ser uma lista de palavras.')
    stops=set(w.lower() for w in words)
    if len(records) < 3: raise ValueError('Modelagem de tópicos exige pelo menos três documentos.')
    features = int(p.get('max_features', 10000))
    if not 2 <= features <= 100000: raise ValueError('Parâmetros de vocabulário inválidos.')
    seed = int(p.get('seed', 42))
    top_n = int(p.get('top_n', 10))
    if not 1 <= top_n <= 50: raise ValueError('top_n deve estar entre 1 e 50.')
    if method == 'lda':
        vectorizer = CountVectorizer(analyzer=lambda x:x,max_features=features)
        matrix=vectorizer.fit_transform(tokens(r.get('text',''),stops) for r in records)
        names=vectorizer.get_feature_names_out()
        if not matrix.shape[1]:raise ValueError('Não há vocabulário após preparação.')
        from sklearn.decomposition import LatentDirichletAllocation
        count = int(p.get('n_topics', 10)); iterations = int(p.get('max_iter', 20))
        if not 2 <= count <= 100 or not 1 <= iterations <= 200: raise ValueError('Parâmetros LDA inválidos.')
        model = LatentDirichletAllocation(n_components=count, max_iter=iterations, random_state=seed, learning_method='batch', n_jobs=1)
        report('Ajustando LDA',60,{'processed_documents':len(records),'phase':'lda_vocabulary'})
        model.fit(matrix)
        labels=[];scores=[]
        for start in range(0,len(records),512):
            probabilities=model.transform(matrix[start:start+512]);labels.extend(probabilities.argmax(axis=1).tolist());scores.extend(probabilities.max(axis=1).tolist())
            report('Atribuindo tópicos LDA',75,{'processed_documents':min(start+512,len(records)),'total_documents':len(records),'phase':'lda_assignments'})
        terms = {i: [{'term': str(names[j]), 'weight': float(weights[j]/weights.sum())} for j in np.argsort(weights)[-top_n:][::-1]] for i, weights in enumerate(model.components_)}
        model_info = {'model': 'sklearn.decomposition.LatentDirichletAllocation', 'seed': seed}
    else:
        from app.core.config import settings
        model_name = p.get('embedding_model') or os.getenv('BERTOPIC_EMBEDDING_MODEL') or getattr(settings,'bertopic_embedding_model','')
        revision = p.get('embedding_revision') or os.getenv('BERTOPIC_EMBEDDING_REVISION') or getattr(settings,'bertopic_embedding_revision','')
        if not model_name or not revision: raise ValueError('Configure explicitamente modelo e revisão dos embeddings BERTopic.')
        from bertopic import BERTopic
        from sentence_transformers import SentenceTransformer
        from umap import UMAP
        from hdbscan import HDBSCAN
        size = int(p.get('min_topic_size', 10))
        if not 2 <= size <= len(records): raise ValueError('Tamanho mínimo do tópico incompatível com o corpus.')
        embedding = SentenceTransformer(model_name, revision=revision, trust_remote_code=False)
        import tempfile
        from .embeddings import encode_documents
        temporary=tempfile.TemporaryDirectory(prefix='radar-embeddings-')
        try:embeddings,text_policy=encode_documents(embedding,records,os.path.join(temporary.name,'embeddings.bin'),p.get('long_text_strategy','truncate'),report)
        except BaseException:
            temporary.cleanup();raise
        # A literal token separator preserves the identical tokenizer used by lexical/LDA.
        bv = CountVectorizer(tokenizer=str.split, token_pattern=None, lowercase=False, max_features=int(p.get('max_features', 10000)))
        model = BERTopic(embedding_model=embedding, vectorizer_model=bv, umap_model=UMAP(n_neighbors=min(15,len(records)-1), n_components=min(5,len(records)-2), random_state=seed, init='random',low_memory=True), hdbscan_model=HDBSCAN(min_cluster_size=size, prediction_data=False), top_n_words=top_n, low_memory=True,calculate_probabilities=False, verbose=False)
        report('Agrupando embeddings e extraindo tópicos',70,{'processed_documents':len(records),'phase':'topic_clustering'})
        try:labels, _ = model.fit_transform([' '.join(tokens(r.get('text',''),stops)) for r in records], embeddings=embeddings)
        finally:del embeddings;temporary.cleanup()
        terms = {i: [{'term': word, 'weight': float(weight)} for word,weight in model.get_topic(i)] for i in sorted(set(labels))}
        model_info = {'model': model_name, 'revision': revision, 'seed': seed, 'outlier_topic': -1}
        model_info['max_sequence_length']=embedding.max_seq_length
        model_info['long_text_policy']=text_policy
        scores = [None] * len(labels)
    counts = Counter(labels)
    return {'topics': [{'id': int(i), 'algorithmic_topic': f'Tópico {i}' if i != -1 else 'Outliers', 'count': counts[i], 'proportion': counts[i]/len(records), 'terms': terms[i]} for i in sorted(terms)], 'assignments': [{'document_id': str(r['id']), 'topic_id': int(label), 'score': score} for r,label,score in zip(records,labels,scores)], 'model': model_info, 'notes': ['Tópicos são resultados computacionais. Nomes e interpretações científicas exigem validação humana.', 'LDA atribui cada documento ao tópico de maior probabilidade; BERTopic preserva o grupo de outliers -1.']}
