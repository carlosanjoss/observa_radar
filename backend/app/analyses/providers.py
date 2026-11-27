"""Only explicitly configured models may run; no official model is assumed."""
import os
from abc import ABC, abstractmethod
from collections import defaultdict

class SentimentProvider(ABC):
    @abstractmethod
    def predict(self, texts): ...

class NERProvider(ABC):
    @abstractmethod
    def predict(self, texts): ...

class TransformersProvider(SentimentProvider, NERProvider):
    def __init__(self, kind, model, revision):
        from transformers import pipeline
        self.kind = kind
        self.pipeline = pipeline('text-classification' if kind == 'sentiment' else 'token-classification', model=model, revision=revision, trust_remote_code=False, **({} if kind == 'sentiment' else {'aggregation_strategy': 'simple'}))
    def predict(self, texts):
        # Reject oversized input: silently truncating would change the analyzed corpus.
        maximum = self.pipeline.tokenizer.model_max_length
        for text in texts:
            if len(self.pipeline.tokenizer.encode(text)) > maximum:
                raise ValueError('Há textos maiores que o limite do modelo. Configure explicitamente uma estratégia antes de executar.')
        return self.pipeline(texts, batch_size=16, truncation=False)

def run(records, kind, p):
    prefix = 'SENTIMENT' if kind == 'sentiment' else 'NER'
    from app.core.config import settings
    provider, model, revision = (p.get(key.lower()) or os.getenv(prefix + '_' + key) or getattr(settings,(prefix+'_'+key).lower(),'') for key in ('PROVIDER','MODEL','REVISION'))
    if not provider or not model or not revision:
        raise ValueError('Modelo de sentimento não configurado.' if kind == 'sentiment' else 'Modelo de entidades não configurado.')
    if provider != 'transformers': raise ValueError('Provider não suportado. Configure transformers explicitamente.')
    results = TransformersProvider(kind,model,revision).predict([str(r.get('text') or '') for r in records])
    output = {'model': {'provider': provider, 'name': model, 'revision': revision}, 'predictions': [{'document_id': str(r['id']), 'result': result} for r,result in zip(records,results)]}
    if kind != 'sentiment':
        entities = defaultdict(lambda: {'frequency': 0, 'document_ids': set()})
        for r, predictions in zip(records,results):
            for entity in predictions:
                item = entities[(entity['word'], entity['entity_group'])]; item['frequency'] += 1; item['document_ids'].add(str(r['id']))
        output['entities'] = [{'entity': word, 'type': group, 'frequency': item['frequency'], 'document_ids': sorted(item['document_ids'])} for (word,group),item in entities.items()]
    # Convert numpy scores to normal JSON values.
    import json
    return json.loads(json.dumps(output, default=lambda x: x.item()))
