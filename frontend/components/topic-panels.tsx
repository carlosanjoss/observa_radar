"use client";
import {useState} from "react";
import {LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend} from "recharts";
import {api} from "@/lib/api";
import {completeTable,percent} from "./panel-tools";
import {formatNumber,tableCsv,download} from "@/lib/result-export";
import {researchLabel} from "@/lib/research-labels";
import {periodLabel} from "./research-panels";

const palette=["#10655e","#985320","#505da2","#a83f68","#477520","#634473","#34678e","#863d34"];
export function TopicCrossing({data,dimension,rows}:{data:any;dimension:string;rows:any[]}){
  const [relative,setRelative]=useState(false);
  const [page,setPage]=useState(0);
  const totals=new Map<string,number>(),matrix=new Map<string,Map<string,number>>();
  for(const row of rows){
    totals.set(row.value,(totals.get(row.value)||0)+row.count);
    const id=String(row.topic_id);
    if(!matrix.has(id))matrix.set(id,new Map());
    matrix.get(id)!.set(row.value,row.count);
  }
  const daily=dimension==="day";
  const keys=[...totals.keys()].sort((a,b)=>daily?a.localeCompare(b):totals.get(b)!-totals.get(a)!||a.localeCompare(b));
  const name=(k:string)=>daily?periodLabel(k):researchLabel(k);
  const topics=[...data.topics].sort((a,b)=>b.count-a.count);
  const shown=topics.slice(page*8,page*8+8);
  const count=(t:any,key:string)=>matrix.get(String(t.id??t.topic_id))?.get(key)||0;
  const ratio=(t:any,key:string)=>count(t,key)/Math.max(1,totals.get(key)!);
  const selected=data.applied_filters?.layer2||[];
  const extra=keys.filter(k=>!selected.includes(k));
  return <>
    {dimension==="layer2"&&!!selected.length&&extra.length>0&&<p className="scientific-note">Os textos selecionados também têm outros rótulos ({extra.map(name).join(", ")}). A seleção aceita qualquer categoria marcada e mantém os demais rótulos do mesmo texto. Use a opção de categorias exclusivas para excluir essas combinações.</p>}
    {daily&&<label>Unidade por dia <select value={relative?"percent":"count"} onChange={e=>setRelative(e.target.value==="percent")}><option value="count">Documentos</option><option value="percent">Percentual</option></select></label>}
    <p>{daily&&!relative?"Número de documentos por dia":"Percentual dos documentos por "+(daily?"dia":dimension==="platform"?"plataforma":"tipo")}{data.analysis_type==="bertopic"?(data.exclude?", excluindo os sem tópico":", incluindo os sem tópico"):""}. {dimension==="layer2"&&"Um texto pode aparecer em mais de um tipo."}</p>
    {topics.length>8&&<div className="table-pager"><button disabled={!page} onClick={()=>setPage(page-1)}>Anteriores</button> Tópicos {page*8+1}–{page*8+shown.length} de {topics.length}<button disabled={(page+1)*8>=topics.length} onClick={()=>setPage(page+1)}>Próximos</button></div>}
    {!daily&&<div className="topic-key" aria-label="Legenda dos tópicos">{shown.map((t,i)=><span key={i} style={{borderColor:palette[i]}}>{t.algorithmic_topic}</span>)}{topics.length>8&&<span style={{borderColor:"#d6dce0"}}>Demais tópicos</span>}</div>}
    {daily?<ResponsiveContainer width="100%" height={380}><LineChart data={keys.map(k=>({day:name(k),...Object.fromEntries(shown.map((t,i)=>["t"+i,relative?ratio(t,k):count(t,k)]))}))} margin={{bottom:24,left:10}}>
      <XAxis dataKey="day" label={{value:"Dia",position:"insideBottom",offset:-12}}/><YAxis width={82} tickFormatter={relative?percent:formatNumber} label={{value:relative?"Percentual":"Documentos",angle:-90,position:"insideLeft"}}/><Tooltip formatter={(v:number)=>relative?percent(v):formatNumber(v)}/><Legend verticalAlign="top"/>
      {shown.map((t,i)=><Line key={i} name={t.algorithmic_topic} dataKey={"t"+i} stroke={palette[i]} isAnimationActive={false}/>)}
    </LineChart></ResponsiveContainer>:<div className="stack-list">{keys.map(k=><div key={k}><span>{name(k)}</span><div className="stack">{shown.map((t,i)=><span key={i} title={t.algorithmic_topic+" · "+percent(ratio(t,k))} style={{width:percentCss(ratio(t,k)),background:palette[i]}}/>)}</div></div>)}
    {topics.length>8&&<small>Cinza indica os tópicos das demais páginas.</small>}</div>}
    <div className="matrix-scroll" tabIndex={0}><table className="matrix" ref={completeTable(()=>topics.map(t=>({Tópico:t.algorithmic_topic,...Object.fromEntries(keys.map(k=>[name(k),formatNumber(count(t,k))+" · "+percent(ratio(t,k))]))})))}><thead><tr><th>Tópico</th>{keys.map(k=><th key={k}>{name(k)}</th>)}</tr></thead>
      <tbody>{shown.map((t,i)=><tr key={i}><th style={{borderLeft:"5px solid "+palette[i]}}>{t.algorithmic_topic}</th>{keys.map(k=><td key={k} style={{backgroundColor:"rgba(22,139,128,"+Math.sqrt(ratio(t,k))*.52+")"}}>{formatNumber(count(t,k))} · {percent(ratio(t,k))}</td>)}</tr>)}</tbody>
    </table></div>
  </>;
}
const percentCss=(value:number)=>100*value+"%";

export function TopicWords({topic,method}:{topic:any;method:string}){
  const [sort,setSort]=useState("model"),[more,setMore]=useState(false);
  const words=sort==="frequency"?topic.frequent_terms:sort==="distinct"?topic.distinct_terms:topic.more_terms||topic.terms||[];
  const max=Math.max(...words.map((w:any)=>sort==="frequency"?w.count:w.weight),.000001);
  return <section><h3>Palavras do tópico</h3>
    <label>Ordem das palavras <select value={sort} onChange={e=>{setSort(e.target.value);setMore(false)}}>
      <option value="model">Peso do modelo</option>
      {topic.frequent_terms&&<option value="frequency">Mais frequentes</option>}
      {topic.distinct_terms&&<option value="distinct">Mais características do tópico</option>}
    </select></label>
    <p>{sort==="frequency"?"Ocorrências nos textos atribuídos ao tópico.":sort==="distinct"?"Ocorrências neste tópico divididas pelo total nos tópicos mais cinco, para reduzir o destaque de palavras raras.":method==="lda"?"O peso indica a participação estimada da palavra no vocabulário do tópico.":"O peso c-TF-IDF indica a importância da palavra neste tópico em relação aos demais."}</p>
    {words.slice(0,more?30:10).map((w:any,i:number)=><div key={i} className="word-weight"><span>{w.term}</span><meter aria-label={w.term} max={max} value={sort==="frequency"?w.count:w.weight}/>{formatNumber(sort==="frequency"?w.count:w.weight)}</div>)}
    {words.length>10&&<button className="text-button" onClick={()=>setMore(!more)}>{more?"Mostrar 10":"Ver mais ("+Math.min(30,words.length)+")"}</button>}
    {!topic.frequent_terms&&<p>Este resultado contém apenas os pesos registrados. Execute a modelagem novamente para calcular frequências e termos característicos.</p>}
  </section>;
}

export function TopicFilters({topic,data,filters,change,marks}:{topic:any;data:any;filters:any;change:(v:any)=>void;marks:string[]}){
  const [status,setStatus]=useState(""),[busy,setBusy]=useState(false);
  const id=topic.id??topic.topic_id;
  async function exportTexts(){
    setBusy(true);
    try {
      const rows:any[]=[];
      for(let page=1;;page++){
        setStatus("Preparando página "+page);
        const response=await api("/analyses/"+data.analysis_id+"/topics/"+id+"/documents?"+new URLSearchParams({...filters,page:String(page),page_size:"100"}));
        rows.push(...response.items.map((r:any)=>({...r,topico:topic.algorithmic_topic,interpretacao:topic.interpretation,marcado:marks.includes(String(r.id))?"Sim":"Não"})));
        if(rows.length>=response.total)break;
        if(!response.items.length)throw Error("Não foi possível recuperar todos os textos.");
      }
      download(new Blob([tableCsv({id:String(id),title:topic.algorithmic_topic,rows})],{type:"text/csv;charset=utf-8"}),"topico-"+id+".csv");
      setStatus(rows.length+" textos exportados.");
    }catch(e:any){setStatus(e.message)}finally{setBusy(false)}
  }
  return <><div className="inline">{["platform","layer2"].map(key=>{
    const field=key==="platform"?key:"category";
    const options=[...new Set<string>((data.topic_crossings?.[key]||[]).filter((r:any)=>String(r.topic_id)===String(id)).map((r:any)=>r.value))];
    return options.length?<label key={key}>{key==="platform"?"Plataforma":"Tipo de preconceito"} <select value={filters[field]} onChange={e=>change({...filters,[field]:e.target.value})}><option value="">Todos</option>{options.map(v=><option key={v} value={v}>{researchLabel(v)}</option>)}</select></label>:null;
  })}<button disabled={busy} className="button" onClick={exportTexts}>Exportar textos do tópico (CSV)</button></div><p role="status">{status}</p></>
}
