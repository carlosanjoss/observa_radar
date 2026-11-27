"""Explicit long-text policy, without discarding trailing tokens in chunk mode."""
import numpy as np

def token_chunks(token_ids,maximum):
    if maximum<1:raise ValueError('Modelo sem capacidade de tokens útil.')
    return (token_ids[i:i+maximum] for i in range(0,len(token_ids),maximum))

def encode_documents(model,records,path,strategy='chunk_mean',progress=None):
    import torch
    if strategy not in ('truncate','chunk_mean'):raise ValueError('Modelo: estratégia de textos longos inválida.')
    report=progress or (lambda *_:None)
    dimension=model.get_sentence_embedding_dimension()
    matrix=np.memmap(path,dtype='float32',mode='w+',shape=(len(records),dimension))
    maximum=int(model.max_seq_length);usable=maximum-model.tokenizer.num_special_tokens_to_add(pair=False)
    total_chunks=0;long_documents=0;max_tokens=0
    short_texts=[];short_indices=[]
    def flush_short():
        nonlocal total_chunks
        if not short_texts:return
        vectors=model.encode(short_texts,batch_size=32,show_progress_bar=False,convert_to_numpy=True)
        matrix[short_indices]=vectors;total_chunks+=len(short_texts)
        short_texts.clear();short_indices.clear()
    model.eval()
    for index,row in enumerate(records):
        text=str(row.get('text') or '')
        encoded=model.tokenizer(text,add_special_tokens=False,truncation=False,verbose=False)
        ids=encoded['input_ids']
        max_tokens=max(max_tokens,len(ids));long_documents+=int(len(ids)>usable)
        if strategy=='truncate' or len(ids)<=usable:
            short_texts.append(text);short_indices.append(index)
            if len(short_texts)==32:flush_short()
        else:
            weighted=np.zeros(dimension,dtype='float64');weight=0;pending=[];weights=[]
            def flush():
                nonlocal weighted,weight,total_chunks
                features=model.tokenizer.pad(pending,padding=True,return_tensors='pt')
                features={k:v.to(model.device) for k,v in features.items()}
                with torch.inference_mode():vectors=model(features)['sentence_embedding'].detach().cpu().numpy()
                weighted+=(vectors*np.asarray(weights)[:,None]).sum(axis=0);weight+=sum(weights);total_chunks+=len(weights)
                pending.clear();weights.clear()
            def prepared_chunks():
                if getattr(encoded,'encodings',None):
                    encoding=encoded.encodings[0];encoding.truncate(usable,stride=0)
                    for chunk in [encoding,*encoding.overflowing]:
                        prepared=model.tokenizer.backend_tokenizer.post_process(chunk,add_special_tokens=True)
                        features={'input_ids':prepared.ids,'attention_mask':prepared.attention_mask}
                        if 'token_type_ids' in model.tokenizer.model_input_names:features['token_type_ids']=prepared.type_ids
                        if len(prepared.ids)>maximum:raise ValueError('Modelo: trecho excede a janela do encoder.')
                        yield features,len(chunk.ids)
                else:
                    for chunk in token_chunks(ids,usable):
                        yield model.tokenizer.prepare_for_model(chunk,add_special_tokens=True,return_attention_mask=True,truncation=False),len(chunk)
            for features,length in prepared_chunks():
                pending.append(features);weights.append(length)
                if len(pending)==32:flush()
            if pending:flush()
            matrix[index]=weighted/weight
        if index%16==0 or index+1==len(records):report('Calculando embeddings',55,{'processed_documents':index+1,'total_documents':len(records),'phase':'embeddings','chunks':total_chunks})
    flush_short();matrix.flush()
    return matrix,{'strategy':strategy,'max_sequence_length':maximum,'chunk_content_tokens':usable,'long_documents':long_documents,'chunks':total_chunks,'max_document_tokens':max_tokens,'aggregation':'Média ponderada pelo número de tokens, sem sobreposição; um embedding por documento.' if strategy=='chunk_mean' else 'Truncamento no limite do encoder.'}
