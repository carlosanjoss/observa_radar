"""Group recorded assignments. No embeddings, model fitting or changes to the parent."""
from collections import Counter, defaultdict
from .topic_quality import diagnostics


def regroup(result, target=None, pair=None):
    topics = {t['id']:t for t in result['topics']}
    regular = set(topics) - {-1}
    if pair is not None:
        if len(set(pair)) != 2 or not set(pair) <= regular:
            raise ValueError('Escolha dois tópicos diferentes, ambos com tema.')
        mapping = {pair[1]:pair[0]}
    else:
        if not isinstance(target,int) or not 1 <= target < len(regular):
            raise ValueError('Escolha um número menor que a quantidade atual de tópicos.')
        ranked = sorted(regular,key=lambda k:(-topics[k]['count'],k))
        anchors = ranked[:target]
        vocabulary = {k:{t['term'] for t in topics[k]['terms'][:10]} for k in regular}
        index = defaultdict(list)
        for key in anchors:
            for word in vocabulary[key]:
                index[word].append(key)
        mapping = {}
        for k in ranked[target:]:
            overlap = Counter(j for word in vocabulary[k] for j in index[word])
            if not overlap:
                raise ValueError('Há tópicos sem palavras comuns com os maiores. Aumente o alvo ou faça fusões manuais.')
            mapping[k] = max(overlap,key=lambda j:(overlap[j]/len(vocabulary[k]|vocabulary[j]),topics[j]['count'],-j))
    groups = defaultdict(list)
    for k in topics:
        groups[mapping.get(k,k)].append(k)
    merged = []
    for key, members in sorted(groups.items()):
        if len(members)==1:
            merged.append(topics[key])
            continue
        weights = Counter()
        count = sum(topics[k]['count'] for k in members)
        for k in members:
            for word in topics[k].get('more_terms') or topics[k]['terms']:
                weights[word['term']] += word['weight'] * topics[k]['count']/max(1,count)
        words = [{'term':w,'weight':v} for w,v in weights.most_common(30)]
        merged.append({'id':key, 'algorithmic_topic':f'Tópico {key+1}', 'count':count,
                       'proportion':sum(topics[k]['proportion'] for k in members),
                       'terms':words[:10], 'more_terms':words, 'members':members})
    assignments = [{**a,'topic_id':mapping.get(a['topic_id'],a['topic_id'])} for a in result['assignments']]
    crossings = {}
    for dimension,rows in result.get('topic_crossings',{}).items():
        counts = Counter()
        for row in rows:
            counts[mapping.get(row['topic_id'],row['topic_id']),row['value']] += row['count']
        crossings[dimension] = [{'topic_id':k,'value':v,'count':n} for (k,v),n in sorted(counts.items())]
    return {**result,'topics':merged,'assignments':assignments,'topic_crossings':crossings,
            'regrouping':{'mapping':mapping,'target':target,'pair':pair},
            'topic_diagnostics':diagnostics(merged,len(assignments)),
            'notes':[*result.get('notes',[]),'Agrupamento posterior sem novo treino. Pesos dos textos vêm do tópico original. Termos combinados por média ponderada pelo tamanho dos tópicos.']}
