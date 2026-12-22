"use client";
import {formatNumber} from "@/lib/result-export";
import {useState} from 'react';
import {TopicDiagnostics} from './topic-diagnostics';
export default function TopicReview({data,onSelect,overview=false}:{data:any;overview?:boolean;onSelect:(t:any)=>void}){
 const [max,setMax]=useState(12);
 const [query,setQuery]=useState(''),[outliers,setOutliers]=useState(false);
 const topics=[...(data.topics||[])].sort((a,b)=>b.count-a.count),quality=data.topic_diagnostics;
 const selected=topics.filter((t:any)=>(!outliers||Number(t.id??t.topic_id)===-1)&&[t.algorithmic_topic,String(Number(t.id??t.topic_id)+1),...(t.terms||[]).map((v:any)=>v.term)].join(' ').toLowerCase().includes(query.toLowerCase()));
 return <section className="topic-review"><h2>Inspecionar tópicos</h2>{quality&&!overview&&<details className="topic-method-record"><summary>Diagnóstico dos tópicos</summary><TopicDiagnostics data={data} quality={quality} onInspect={id=>{const match=topics.find((topic:any)=>Number(topic.id??topic.topic_id)===id);if(match)onSelect(match);}}/></details>}
 <label>Buscar tópico ou termo<input value={query} onChange={e=>setQuery(e.target.value)}/></label><label><input type="checkbox" checked={outliers} onChange={e=>setOutliers(e.target.checked)}/> Mostrar somente outliers</label>
 <div className="topic-review-grid">{selected.slice(0,max).map((t:any)=><button key={t.id??t.topic_id} onClick={()=>onSelect(t)}><strong>{t.algorithmic_topic}</strong><span>{formatNumber(t.count)} documentos</span><small>{(t.terms||[]).slice(0,6).map((v:any)=>v.term).join(' · ')}</small></button>)}</div>{selected.length>max&&<button className="text-button" onClick={()=>setMax(max+12)}>Ver mais tópicos ({selected.length-max} restantes)</button>}{!selected.length&&<p>Nenhum tópico nesta seleção.</p>}<p>Selecione um tópico para ler os textos reais e registrar sua interpretação. Sobreposição de palavras não comprova redundância temática.</p></section>;
}
