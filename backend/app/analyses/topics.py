import os
from collections import Counter
from datetime import datetime
from zoneinfo import ZoneInfo
from .text import tokens,DEFAULT_STOPWORDS
from .matching import form_normalizer

def run(records, method, p,progress=None):
    import numpy as np
    from sklearn.feature_extraction.text import CountVectorizer
    report=progress or (lambda *_:None)
    words=p.get('stopwords',DEFAULT_STOPWORDS)
    if not isinstance(words,list) or any(not isinstance(w,str) for w in words):raise ValueError('Stopwords devem ser uma lista de palavras.')
    mode = p.get('normalization', p.get('word_form', 'none'))
    normalize = form_normalizer(mode)
    stops={normalize(w.casefold()) for w in words}
    def prepared(text):
        return [word for token in tokens(text, ()) if (word := normalize(token)) not in stops]
    if len(records) < 3: raise ValueError('Modelagem de tópicos exige pelo menos três documentos.')
    features = int(p.get('max_features', 10000))
    if not 2 <= features <= 100000: raise ValueError('Parâmetros de vocabulário inválidos.')
    seed = int(p.get('seed', 42))
    top_n = int(p.get('top_n', 10))
    if not 1 <= top_n <= 50: raise ValueError('top_n deve estar entre 1 e 50.')
    displayed = max(top_n,30)
    if method == 'lda':
        vectorizer = CountVectorizer(analyzer=lambda x:x,max_features=features)
        try:
            matrix=vectorizer.fit_transform(prepared(r.get('text')) for r in records)
        except ValueError as exc:
            if 'empty vocabulary' in str(exc):
                raise ValueError('Não há vocabulário após a limpeza dos textos.') from exc
            raise
        names=vectorizer.get_feature_names_out()
        if not matrix.shape[1]:raise ValueError('Não há vocabulário após preparação.')
        from sklearn.decomposition import LatentDirichletAllocation
        count = int(p.get('n_topics', 10)); iterations = int(p.get('max_iter', 20))
        if not 2 <= count <= 100 or not 1 <= iterations <= 200: raise ValueError('Parâmetros LDA inválidos.')
        model = LatentDirichletAllocation(n_components=count, max_iter=iterations, random_state=seed, learning_method='batch', n_jobs=1)
        report('Ajustando LDA',60,{'processed_documents':len(records),'phase':'lda_vocabulary'})
        valid=np.flatnonzero(matrix.getnnz(axis=1))
        if len(valid)<2:
            raise ValueError('Modelagem de tópicos exige ao menos dois textos com vocabulário utilizável.')
        model.fit(matrix[valid])
        labels=[None]*len(records);scores=[None]*len(records)
        for start in range(0,len(valid),512):
            indices=valid[start:start+512]
            probabilities=model.transform(matrix[indices])
            for index,label,score in zip(indices,probabilities.argmax(axis=1),probabilities.max(axis=1)):
                labels[index],scores[index]=int(label),float(score)
            report('Atribuindo tópicos LDA',75,{'processed_documents':min(start+512,len(valid)),'total_documents':len(valid),'phase':'lda_assignments'})
        terms = {i: [{'term': str(names[j]), 'weight': float(weights[j]/weights.sum())} for j in np.argsort(weights)[-displayed:][::-1]] for i, weights in enumerate(model.components_)}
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
        model = BERTopic(embedding_model=embedding, vectorizer_model=bv, umap_model=UMAP(n_neighbors=min(15,len(records)-1), n_components=min(5,len(records)-2), random_state=seed, init='random',low_memory=True), hdbscan_model=HDBSCAN(min_cluster_size=size, prediction_data=False), top_n_words=displayed, low_memory=True,calculate_probabilities=False, verbose=False)
        report('Agrupando embeddings e extraindo tópicos',70,{'processed_documents':len(records),'phase':'topic_clustering'})
        try:
            valid=[];documents=[]
            for index,row in enumerate(records):
                text = str(row.get('text') or '').strip()
                if text:
                    valid.append(index)
                    documents.append(' '.join(prepared(text)))
            if len(valid) < max(3,size) or not any(documents):
                raise ValueError('Modelagem de tópicos sem textos ou vocabulário suficientes para BERTopic.')
            eligible_embeddings=embeddings if len(valid)==len(records) else embeddings[valid]
            valid_labels, strengths = model.fit_transform(documents, embeddings=eligible_embeddings)
            labels=[None]*len(records)
            for index,label in zip(valid,valid_labels):labels[index]=int(label)
        finally:del embeddings;temporary.cleanup()
        terms = {i: [{'term': word, 'weight': float(weight)} for word,weight in model.get_topic(i) if word.strip()] for i in sorted(set(valid_labels))}
        model_info = {'model': model_name, 'revision': revision, 'seed': seed, 'outlier_topic': -1}
        model_info['max_sequence_length']=embedding.max_seq_length
        model_info['long_text_policy']=text_policy
        scores = [None] * len(labels)
        if strengths is not None:
            for index,strength in zip(valid,strengths):
                if labels[index] != -1 and np.isfinite(strength): scores[index] = float(strength)
    counts = Counter(label for label in labels if label is not None)
    eligible = sum(counts.values())
    model_info.update(normalization=mode, language='pt')
    assignments=[]
    frequencies = {i:Counter() for i in terms}
    crossings={dimension:Counter() for dimension in ('platform','layer2','day')}
    timezone = ZoneInfo(p.get('date_timezone') or 'America/Sao_Paulo')
    for row,label,score in zip(records,labels,scores):
        if label is None:continue
        frequencies[label].update(prepared(row.get('text')))
        assignments.append({'document_id': str(row['id']), 'topic_id': int(label), 'score': score})
        for dimension in ('platform','layer2'):
            values=row.get(dimension)
            values=values if isinstance(values,list) else [values]
            crossings[dimension].update((label,str(value)) for value in set(values) if value is not None and value!='')
        if row.get('created_at'):
            try:
                stamp=datetime.fromisoformat(str(row['created_at']))
                day=(stamp.astimezone(timezone) if stamp.tzinfo else stamp).date().isoformat()
                crossings['day'][label,day]+=1
            except ValueError:pass
    overall = Counter()
    for freq in frequencies.values():
        overall.update(freq)
    def word_lists(i):
        freq = frequencies[i]
        common = [{'term':w,'count':n} for w,n in freq.most_common(30)]
        distinct = sorted(({'term':w,'count':n,'weight':n/(overall[w]+5)} for w,n in freq.items()),
                          key=lambda x:(-x['weight'],-x['count'],x['term']))[:30]
        return {'frequent_terms':common,'distinct_terms':distinct}
    return {
        'topics':[{'id':int(i),'algorithmic_topic':f'Tópico {i+1}' if i!=-1 else 'Sem tópico',
                   'count':counts[i],'proportion':counts[i]/eligible,'terms':terms[i][:top_n], 'more_terms':terms[i][:30], **word_lists(i)} for i in sorted(terms)],
        'assignments':assignments,'model':model_info,'eligible_documents':eligible,'excluded_documents':len(records)-eligible,
        'topic_crossings':{dimension:[{'topic_id':int(label),'value':value,'count':count}
            for (label,value),count in sorted(table.items())] for dimension,table in crossings.items()},
        'notes':['As proporções usam os documentos elegíveis. No LDA, textos sem vocabulário utilizável ficam fora das atribuições.',
                 'No BERTopic, as palavras ignoradas e o agrupamento das formas afetam os termos apresentados. Os embeddings usam o texto original.',
                 'Grupos multirrótulo podem se sobrepor. O grupo -1 do BERTopic reúne documentos sem tópico.'],
    }
