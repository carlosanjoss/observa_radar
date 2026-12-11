"use client";
import {useState} from 'react';
import {TopicDiagnostics} from './topic-diagnostics';
export default function TopicReview({data,onSelect}:{data:any;onSelect:(t:any)=>void}){
 const [query,setQuery]=useState(''),[outliers,setOutliers]=useState(false);
 const topics=data.topics||[],quality=data.topic_diagnostics;
 const selected=topics.filter((t:any)=>(!outliers||Number(t.id??t.topic_id)===-1)&&[t.algorithmic_topic,String(Number(t.id??t.topic_id)+1),...(t.terms||[]).map((v:any)=>v.term)].join(' ').toLowerCase().includes(query.toLowerCase()));
 return <section className="topic-review"><h2>Inspecionar tópicos</h2>{quality&&<details className="topic-method-record"><summary>Diagnóstico dos tópicos</summary><TopicDiagnostics quality={quality} onInspect={id=>{const match=topics.find((topic:any)=>Number(topic.id??topic.topic_id)===id);if(match)onSelect(match);}}/></details>}
 <label>Buscar tópico ou termo<input value={query} onChange={e=>setQuery(e.target.value)}/></label><label><input type="checkbox" checked={outliers} onChange={e=>setOutliers(e.target.checked)}/> Mostrar somente outliers</label>
 <div className="topic-review-grid">{selected.map((t:any)=><button key={t.id??t.topic_id} onClick={()=>onSelect(t)}><strong>{t.algorithmic_topic}</strong><span>{t.count} documentos</span><small>{(t.terms||[]).slice(0,6).map((v:any)=>v.term).join(' · ')}</small></button>)}</div>{!selected.length&&<p>Nenhum tópico nesta seleção.</p>}<p>Selecione um tópico para ler os textos reais e registrar sua interpretação. Sobreposição de palavras não comprova redundância temática.</p></section>;
}
