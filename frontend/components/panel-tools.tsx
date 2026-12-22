"use client";
import {useEffect,useState} from "react";
import {chartSvg,download,tableCsv,formatNumber} from "@/lib/result-export";
import {researchLabel} from "@/lib/research-labels";

export const percent=(value:number)=>!Number.isFinite(value)?"—":value.toLocaleString("pt-BR",{style:"percent",minimumFractionDigits:1,maximumFractionDigits:1});
export function formHint(forms?:Record<string,number>){
  return forms?"Formas agrupadas · "+Object.entries(forms).map(([w,n])=>w+" ("+formatNumber(n)+")").join(", "):"";
}
type Rows = Record<string,any>[];
const sources = new WeakMap<HTMLTableElement,()=>Rows|Promise<Rows>>();
export const completeTable=(source:()=>Rows|Promise<Rows>)=>(node:HTMLTableElement|null)=>{
  if(node)sources.set(node,source);
};
export function PanelTools({id,title}:{id:string;title:string}){
  const [elements,setElements]=useState({svg:false,table:false});
  const card=()=>document.querySelector<HTMLElement>('[data-chart-id="'+id+'"]');
  const graphic=()=>card()?.querySelector<SVGSVGElement>("svg[data-export-svg],svg.recharts-surface");
  useEffect(()=>{
    const root=card();
    if(!root)return;
    function refresh(){
      const svg=!!graphic(),table=!!root?.querySelector("table");
      setElements(old=>old.svg===svg&&old.table===table?old:{svg,table});
    }
    const observer=new MutationObserver(refresh);
    observer.observe(root,{childList:true,subtree:true});refresh();
    return ()=>observer.disconnect();
  },[id]);
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  async function csv(){
    setBusy(true);setError("");
    try {
    const rows:Record<string,string>[]=[];
    for(const [i,table] of Array.from(card()?.querySelectorAll("table")||[]).entries()){
      const source=sources.get(table);
      if(source){
        for(const row of await source())rows.push({Tabela:String(i+1),...row});
        continue;
      }
      const headers=Array.from(table.querySelectorAll("thead th"),th=>th.textContent?.trim()||"");
      table.querySelectorAll<HTMLTableRowElement>("tbody tr,tfoot tr").forEach(tr=>{
        const row:Record<string,string>={Tabela:String(i+1)};
        Array.from(tr.cells).forEach((cell,j)=>{if(!cell.querySelector("button")||cell.tagName==="TH")row[(j+1)+" "+(headers[j]||"")]=cell.textContent?.trim()||"";});
        rows.push(row);
      });
    }
    download(new Blob([tableCsv({id,title,rows})],{type:"text/csv;charset=utf-8"}),id+".csv");
    }catch(e:any){setError(e.message)}finally{setBusy(false)}
  }
  return <div className="panel-tools">
    {elements.svg&&<button className="text-button" onClick={()=>{const svg=graphic();if(svg)download(chartSvg(svg,title,card()?.dataset.chartCaption||""),id+".svg")}}>Imagem SVG</button>}
    {elements.table&&<button className="text-button" disabled={busy} onClick={csv}>{busy?"Preparando CSV…":"CSV (tabela completa)"}</button>}
    {error&&<span role="alert">{error}</span>}
  </div>
}

export function DictionarySummary({data}:{data:any}){
  const dicts=data.dictionaries||[data];
  const groups=dicts[0].dimension_summary||[];
  const [fit,setFit]=useState(false);
  const peaks=dicts.map((d:any)=>(d.dimension_summary||[]).reduce((m:number,r:any)=>Math.max(m,r.frequency||0),0));
  const maximum=fit?Math.max(...peaks)||1:1;
  return <>
    <div className="dict-summary">{dicts.map((d:any)=><div key={d.dictionary_name}><strong>{d.dictionary_name} · {d.results?.length??0} termos</strong>
      <p>{formatNumber(d.documents_with_term??0)} textos ({percent(d.documents_with_term/(d.total_documents||1))}) têm ao menos um termo.</p></div>)}</div>
    {dicts.length>1&&<p>{data.shared_documents==null?"Recalcule para obter o cruzamento entre dicionários.":formatNumber(data.shared_documents)+" textos com termos de "+(dicts.length===2?"ambos os dicionários.":"pelo menos dois dicionários.")}</p>}
    <label className="radar-check"><input type="checkbox" checked={fit} onChange={e=>setFit(e.target.checked)}/>Ajustar ao maior valor</label>
    <div className="matrix-scroll"><table className="matrix"><caption>Textos com ao menos um termo por grupo · escala comum de 0 a {fit?percent(maximum):"100%"}</caption>
      <thead><tr><th>Grupo</th>{dicts.map((d:any)=><th key={d.dictionary_name}>{d.dictionary_name}</th>)}</tr></thead>
      <tbody>{groups.map((g:any,i:number)=><tr key={g.dimension_value}><th>{String(g.dimension_value).split(" × ").map(researchLabel).join(" × ")}</th>
        {dicts.map((d:any,j:number)=>{const r=d.dimension_summary?.[i];if(!r)return <td key={d.dictionary_name}>—</td>;const peak=r.frequency>0&&r.frequency===peaks[j];return <td className={peak?"dict-peak":""} key={d.dictionary_name}>{peak&&<strong>Maior proporção · </strong>}<span>{formatNumber(r.documents_with_term)} de {formatNumber(r.total_documents)} · {percent(r.frequency)}</span><meter min={0} max={maximum} value={r.frequency} aria-label={d.dictionary_name+" "+g.dimension_value}/></td>})}</tr>)}</tbody></table></div>
  </>;
}
