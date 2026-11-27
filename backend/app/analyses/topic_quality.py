"""Descriptive diagnostics, not empirical validation of topic quality."""
def diagnostics(topics,total):
    import heapq
    regular=[t for t in topics if t['id']!=-1]
    sets={t['id']:{x['term'] for x in t.get('terms',[])[:10]} for t in regular}
    pairs=[];index={}
    for identity,terms in sets.items():
        for term in terms:index.setdefault(term,set()).add(identity)
    for left,a in sets.items():
        candidates=set().union(*(index[t] for t in a)) if a else set()
        for right in candidates:
            if right<=left:continue
            b=sets[right];union=a|b
            overlap=len(a&b)/len(union) if union else 0
            if overlap>=.25:
                heapq.heappush(pairs,(overlap,left,right,sorted(a&b)))
                if len(pairs)>50:heapq.heappop(pairs)
    outliers=sum(t['count'] for t in topics if t['id']==-1)
    return {'outlier_documents':outliers,'outlier_fraction':outliers/total if total else 0,'regular_topics':len(regular),'small_topics':[t['id'] for t in regular if t['count']<5],'overlap_candidates':[{'left':a,'right':b,'jaccard':round(score,4),'shared_terms':terms} for score,a,b,terms in sorted(pairs,reverse=True)],'definition':'Até 50 pares com maior Jaccard entre até 10 termos principais; candidatos a inspeção, sem fusão automática e sem inferência de coerência científica.'}
