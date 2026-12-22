import { ScrollableRegion } from "./scrollable-region";
import {FieldTable} from "./field-table";
import {formatNumber} from "@/lib/result-export";

import {useState} from "react";
import {post} from "@/lib/api";
export function TopicDiagnostics({quality,onInspect,data}:{quality:any;data?:any;onInspect?:(id:number)=>void}) {
  const pairs = quality.overlap_candidates || [];
  const small = quality.small_topics || [];
  const regular=(data?.topics||[]).filter((t:any)=>t.id!==-1);
  const [target,setTarget]=useState(Math.min(30,Math.max(1,Math.floor(regular.length/2))));
  const [left,setLeft]=useState(regular[0]?.id),[right,setRight]=useState(regular[1]?.id);
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const canGroup=data?.analysis_type==="bertopic" && regular.length>1 && data.snapshot && data.analysis_id;
  const warning=quality.regular_topics>50||quality.outlier_fraction>=.3;
  function words(id:number){
    return regular.find((t:any)=>t.id===id)?.terms?.slice(0,3).map((w:any)=>w.term).join(", ");
  }
  function name(id:number){
    const topic=regular.find((t:any)=>t.id===id);
    return topic?.algorithmic_topic||"Tópico "+(id+1);
  }
  async function group(pair?:number[]){
    if(!confirm((pair?"Fundir "+name(pair[0])+" e "+name(pair[1])+"?":"Reduzir para "+target+" tópicos?")+" Uma nova análise preservará a original. Não haverá novo treinamento."))return;
    setBusy(true);setError("");
    try{
      const result=await post("/analyses/"+data.analysis_id+"/topics/regroup",pair?{pair}:{target});
      window.location.assign("/analyses/"+result.id);
    }catch(e:any){setBusy(false);setError(e.message)}
  }
  return <div className="topic-diagnostics">
    <p className={warning?"topic-warning":"chart-caption"}>{warning?"Atenção. ":""}Sinalizamos mais de 50 tópicos ou pelo menos 30% dos documentos sem tópico. São limites de revisão, não critérios de validade.</p>
    {canGroup&&<><p>O agrupamento usa as atribuições salvas, sem treinar novamente. A redução mantém os maiores tópicos e aproxima os demais pela semelhança de Jaccard das dez principais palavras. A análise original fica disponível.</p>
      <div className="inline"><label>Quantidade desejada <input type="number" min={1} max={regular.length-1} value={target} onChange={e=>setTarget(Number(e.target.value))}/></label>
      <button className="button" disabled={busy||!Number.isInteger(target)||target<1||target>=regular.length} onClick={()=>group()}>Reduzir para {target} tópicos</button></div>
      <div className="inline">{[left,right].map((value,i)=><label key={i}>Tópico {i+1} <select value={value} onChange={e=>(i?setRight:setLeft)(Number(e.target.value))}>{regular.map((t:any)=><option key={t.id} value={t.id}>{t.algorithmic_topic}</option>)}</select></label>)}
      <button className="button" disabled={busy||left===right} onClick={()=>group([left,right])}>Fundir tópicos</button></div></>}
    {error&&<p role="alert">{error}</p>}
    <FieldTable caption="Indicadores do diagnóstico" rows={[
      ["Tópicos regulares",formatNumber(quality.regular_topics)],
      ["Documentos em outliers",formatNumber(quality.outlier_documents)+" ("+formatNumber(100*quality.outlier_fraction)+"%)"],
      ["Tópicos pequenos (menos de 5 documentos)",small.map((value:number)=>name(value)).join(", ") || "Nenhum"],
    ]}/>
    <h3>Sobreposições com Jaccard ≥ 0,25</h3>
    <ScrollableRegion className="result-table-scroll" label="Sobreposições entre tópicos"><table className="topic-overlaps">
      <caption className="visually-hidden">Sobreposições entre tópicos</caption>
      <thead><tr><th scope="col">Par de tópicos</th><th scope="col">Jaccard</th><th scope="col">Termos compartilhados</th></tr></thead>
      <tbody>{pairs.length ? pairs.map((pair:any)=><tr key={pair.left+":"+pair.right}>
        <th scope="row">{[pair.left,pair.right].map(id=><div key={id}>{name(id)} {words(id)&&!name(id).includes(words(id))&&<small> · {words(id)}</small>} {onInspect&&<button className="text-button" onClick={()=>onInspect(id)}>Ver textos</button>}</div>)}
          {canGroup&&<button className="text-button" disabled={busy} onClick={()=>group([pair.left,pair.right])}>Fundir estes dois</button>}</th>
        <td>{Number(pair.jaccard).toLocaleString("pt-BR",{maximumFractionDigits:4})}</td>
        <td>{pair.shared_terms.join(", ")}</td>
      </tr>) : <tr><td colSpan={3}>Nenhum par atingiu o limiar de 0,25.</td></tr>}</tbody>
    </table></ScrollableRegion>
    {quality.definition && <p className="chart-caption">{quality.definition}</p>}
  </div>;
}
