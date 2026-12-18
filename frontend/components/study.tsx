"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {api} from "@/lib/api";
import {download,methodNames} from "@/lib/result-export";
import ResultCharts from "./result-charts";

const availableMethods=["descriptive","lexical","lda","bertopic","wordscores","wordfish","network"];
const statusNames:Record<string,string>={completed:"Concluída",queued:"Na fila",running:"Em execução",failed:"Falhou",cancelled:"Cancelada"};

export default function Study({id}:{id:string}){
  const [study,setStudy]=useState<any>(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [selected,setSelected]=useState(0);
  const [result,setResult]=useState<any>(null);
  useEffect(()=>{api("/studies/"+id).then(setStudy).catch((e)=>setError(e.message));},[id]);
  useEffect(()=>{const analysis=study?.analyses?.[selected];if(!analysis||analysis.status!=="completed"){setResult(null);return;}let active=true;setResult(null);api("/analyses/"+analysis.id+"/results").then((value)=>{if(active)setResult(value);}).catch((e)=>{if(active)setError(e.message);});return()=>{active=false;};},[study,selected]);
  if(error)return <p role="alert">{error}</p>;
  if(!study)return <p role="status">Carregando estudo…</p>;
  const analyses=study.analyses as any[];
  const current=analyses[selected]||analyses[0];
  const done=new Set(analyses.filter((a)=>a.status==="completed").map((a)=>a.analysis_type));
  const pending=availableMethods.filter((method)=>!done.has(method));
  return <section className="panel project-form" aria-label="Estudo">
    <h1>Estudo com corpus preservado</h1>
    <p>{study.dataset_id} · {study.snapshot.document_count.toLocaleString("pt-BR")} documentos · preservado em {new Date(study.snapshot.captured_at).toLocaleString("pt-BR")}</p>
    <p>Versão dos dados: SHA-256 {study.snapshot.sha256}</p>
    <details><summary>Ver recorte registrado</summary><pre>{JSON.stringify(study.filters,null,2)}</pre></details>
    <h2>Análises do estudo</h2>
    <div className="dimension-tabs" role="tablist" aria-label="Análises realizadas">
      {analyses.map((analysis,index)=><button key={analysis.id} type="button" role="tab" aria-selected={index===selected} className={index===selected?"active":""} onClick={()=>setSelected(index)}>{methodNames[analysis.analysis_type]||analysis.analysis_type}</button>)}
    </div>
    {current&&<div role="tabpanel" className="study-analysis">
      <h3>{current.name}</h3>
      <p>{statusNames[current.status]||current.status} · {new Date(current.created_at).toLocaleString("pt-BR")}</p>
      {current.result_integrity?.status==="invalid"&&<p role="alert">Resultado numérico inválido; revise antes de citar.</p>}
      <details><summary>Parâmetros registrados</summary><pre>{JSON.stringify(current.parameters,null,2)}</pre></details>
      {current.status==="completed"&&(result?<ResultCharts data={{...result,analysis_id:current.id,analysis_type:current.analysis_type,applied_filters:study.filters,topics:result.topics?.map((t:any)=>({...t,algorithmic_topic:t.topic_name||t.algorithmic_topic}))}}/>:<p role="status">Carregando resultados…</p>)}
      <p><Link href={"/analyses/"+current.id}>Abrir resultados completos →</Link></p>
    </div>}
    <h2>Próximas análises</h2>
    <p>{pending.length?pending.map((method)=><span className="study-method" key={method}>{methodNames[method]||method} · pendente</span>):"Todos os métodos disponíveis foram concluídos."}</p>
    <p><Link href={"/analyses/new?from="+encodeURIComponent(analyses.at(-1)?.id||study.id)}>Fazer outra análise com este recorte →</Link></p>
    <button disabled={busy} onClick={async()=>{setBusy(true);try{const result=await api("/studies/"+id+"/export");download(new Blob([JSON.stringify(result,null,2)],{type:"application/json"}),"radar-estudo-"+study.id+".json");}catch(e:any){setError(e.message);}finally{setBusy(false);}}}>Exportar estudo completo</button>
    <p>O arquivo JSON reúne recorte, versão, parâmetros, métodos e resultados de todas as análises concluídas.</p>
  </section>;
}
