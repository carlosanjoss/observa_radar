"use client";
import { useEffect, useMemo, useState } from "react";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, Legend } from "recharts";
import { api } from "@/lib/api";
import { dimensionNames, formatNumber } from "@/lib/result-export";
import { researchLabel } from "@/lib/research-labels";

export function periodLabel(value: string) {
  return /^\d{4}(-\d{2}){1,2}$/.test(value) ? value.split("-").reverse().join("/") : value;
}

export function CrossTable({data}:{data:any}) {
  const matrix = new Map<string,Map<string,number>>();
  const cols = new Map<string,number>();
  for (const cell of data.contingency) {
    const row = matrix.get(cell.row) || new Map();
    row.set(cell.column,cell.count);
    matrix.set(cell.row,row);
    cols.set(cell.column,(cols.get(cell.column)||0)+cell.count);
  }
  const [d1,d2]=data.cross_dimensions;
  const percent=(n:number,d:number)=>d?formatNumber(100*n/d)+"%":"—";
  const total=[...cols.values()].reduce((a,b)=>a+b,0);
  return <div className="result-table-scroll"><table><caption>{dimensionNames[d1]} × {dimensionNames[d2]}. Cada célula mostra a contagem e a porcentagem das atribuições da linha. Um documento pode contribuir em mais de uma célula.</caption>
    <thead><tr><th>{dimensionNames[d1]}</th>{[...cols.keys()].map(c=><th key={c}>{researchLabel(c)}</th>)}<th>Total de atribuições</th><th>% do total de atribuições</th></tr></thead>
    <tbody>{[...matrix].map(([k,row])=>{const sum=[...row.values()].reduce((a,b)=>a+b,0);return <tr key={k}><th>{researchLabel(k)}</th>{[...cols.keys()].map(c=><td key={c}>{formatNumber(row.get(c)||0)} ({percent(row.get(c)||0,sum)})</td>)}<td>{formatNumber(sum)}</td><td>{percent(sum,total)}</td></tr>})}</tbody>
    <tfoot><tr><th>Total</th>{[...cols].map(([k,n])=><td key={k}>{formatNumber(n)}</td>)}<td>{formatNumber(total)}</td><td>{percent(total,total)}</td></tr></tfoot></table></div>
}

export function TimeBreakdown({data}:{data:any}) {
  const [dim,setDim]=useState("platform"),[pct,setPct]=useState(false);
  const dimensions=Array.from(new Set<string>(data.time_breakdown.map((r:any)=>r.dimension)));
  const chosen=dimensions.includes(dim)?dim:dimensions[0];
  const {labels,points}=useMemo(()=>{
    const values=new Map<string,Map<string,number>>(), keys=new Set<string>();
    for(const r of data.time_breakdown){
      if(r.dimension!==chosen || (chosen==="layer3" && r.value.toUpperCase()==="ABSTAIN"))continue;
      keys.add(r.value);const row=values.get(r.period)||new Map();row.set(r.value,r.count);values.set(r.period,row);
    }
    const labels=[...keys];
    return {labels,points:data.time_series.map((r:any)=>Object.assign({period:periodLabel(r.period)},Object.fromEntries(labels.map((v,i)=>{const n=values.get(r.period)?.get(v)||0;return ["v"+i,pct?100*n/r.count:n]}))))};
  },[data,chosen,pct]);
  return <><div className="inline"><label>Separar por <select value={chosen} onChange={e=>setDim(e.target.value)}>{dimensions.map(k=><option key={k} value={k}>{dimensionNames[k]}</option>)}</select></label>
    <label>Medida <select value={pct?"percent":"count"} onChange={e=>setPct(e.target.value==="percent")}><option value="count">Documentos</option><option value="percent">% dos documentos do período</option></select></label></div>
    <div style={{height:340}}><ResponsiveContainer><LineChart data={points}><XAxis dataKey="period"/><YAxis/><Tooltip formatter={(v:any)=>formatNumber(Number(v))+(pct?"%":"")}/><Legend/>{labels.map((v,i)=><Line key={v} dataKey={"v"+i} name={researchLabel(v)} dot={false} strokeWidth={2} stroke={`hsl(${(250+i*137)%360} 55% 40%)`} isAnimationActive={false}/>)}</LineChart></ResponsiveContainer></div>
    <details><summary>Consultar valores por período</summary><div className="result-table-scroll"><table><thead><tr><th>Período</th>{labels.map(v=><th key={v}>{researchLabel(v)}</th>)}</tr></thead><tbody>{points.map((p:any)=><tr key={p.period}><th>{p.period}</th>{labels.map((v,i)=><td key={v}>{formatNumber(p["v"+i])}{pct?"%":""}</td>)}</tr>)}</tbody></table></div></details></>;
}

export function Occurrences({data}:{data:any}) {
  const [page,setPage]=useState(1),[platform,setPlatform]=useState(""),[order,setOrder]=useState("source");
  const [result,setResult]=useState<any>(null),[error,setError]=useState("");
  const indexed=!!data.indexed_occurrences;
  useEffect(()=>{
    let active=true;
    setResult(null);setError("");
    if(indexed){
      const query=new URLSearchParams({page:String(page),page_size:"20",platform,order});
      api("/analyses/"+data.analysis_id+"/occurrences?"+query).then(r=>{if(active)setResult(r)}).catch(e=>{if(active)setError(e.message)});
    }
    return ()=>{active=false};
  },[data.analysis_id,indexed,page,order,platform]);
  const options=Array.from(new Set<string>([...(data.platforms||[]),...(data.examples||[]).map((x:any)=>x.platform)].filter(Boolean)));
  const rows=indexed?(result?.items||[]):(data.examples||[]).slice((page-1)*20,page*20);
  const total=indexed?(result?.total??0):(data.examples||[]).length;
  return <><p>Cada linha mostra uma ocorrência com até {data.window} palavras de cada lado.</p>
    {indexed?<div className="inline"><label>Plataforma <select value={platform} onChange={e=>{setPlatform(e.target.value);setPage(1)}}><option value="">Todas</option>{options.map(v=><option key={v}>{v}</option>)}</select></label>
    <label>Ordenar por <select value={order} onChange={e=>{setOrder(e.target.value);setPage(1)}}>{Object.entries({source:"Documento",platform:"Plataforma",date:"Data",left:"Vizinho esquerdo",right:"Vizinho direito"}).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label></div>:<p>Execução anterior: exemplos preservados. Reconfigure para pesquisar todas as ocorrências.</p>}
    {error?<p role="alert">{error}</p>:indexed&&!result?<p role="status">Consultando ocorrências…</p>:<><p>{rows.length?((page-1)*20+1)+"–"+((page-1)*20+rows.length):0} de {formatNumber(total)} ocorrências nesta seleção</p>
    <div className="result-table-scroll"><table><thead><tr>{["Contexto esquerdo","Termo","Contexto direito","Plataforma","Data"].map(v=><th key={v}>{v}</th>)}</tr></thead><tbody>{rows.map((r:any,i:number)=><tr key={i}><td style={{textAlign:"right"}}>{r.left}</td><th>{r.term}</th><td>{r.right}</td><td>{r.platform||"—"}</td><td>{r.created_at?new Date(r.created_at).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"}):"—"}</td></tr>)}</tbody></table></div>
    <div className="table-pager"><button disabled={page===1} onClick={()=>setPage(page-1)}>Anterior</button><button disabled={20*page>=total} onClick={()=>setPage(page+1)}>Ver mais ocorrências</button></div></>}</>;
}
