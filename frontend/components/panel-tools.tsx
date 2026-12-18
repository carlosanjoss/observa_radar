"use client";
import {useEffect,useState} from "react";
import {chartSvg,download,tableCsv,formatNumber} from "@/lib/result-export";
import {researchLabel} from "@/lib/research-labels";

export const percent=(value:number)=>!Number.isFinite(value)?"—":value.toLocaleString("pt-BR",{style:"percent",minimumFractionDigits:1,maximumFractionDigits:1});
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
  function csv(){
    const rows:Record<string,string>[]=[];
    card()?.querySelectorAll("table").forEach((table,i)=>{
      const headers=Array.from(table.querySelectorAll("thead th"),th=>th.textContent?.trim()||"");
      table.querySelectorAll<HTMLTableRowElement>("tbody tr,tfoot tr").forEach(tr=>{
        const row:Record<string,string>={Tabela:String(i+1)};
        Array.from(tr.cells).forEach((cell,j)=>{if(!cell.querySelector("button")||cell.tagName==="TH")row[(j+1)+" "+(headers[j]||"")]=cell.textContent?.trim()||"";});
        rows.push(row);
      });
    });
    download(new Blob([tableCsv({id,title,rows})],{type:"text/csv;charset=utf-8"}),id+".csv");
  }
  return <div className="panel-tools">
    {elements.svg&&<button className="text-button" onClick={()=>{const svg=graphic();if(svg)download(chartSvg(svg,title,card()?.dataset.chartCaption||""),id+".svg")}}>Imagem SVG</button>}
    {elements.table&&<button className="text-button" onClick={csv}>CSV da página</button>}
  </div>
}

export function DictionarySummary({data}:{data:any}){
  const dicts=data.dictionaries||[data];
  const groups=dicts[0].dimension_summary||[];
  return <>
    <div className="dict-summary">{dicts.map((d:any)=><div key={d.dictionary_name}><strong>{d.dictionary_name} · {d.results?.length??0} termos</strong>
      <p>{formatNumber(d.documents_with_term??0)} textos ({percent(d.documents_with_term/(d.total_documents||1))}) têm ao menos um termo.</p></div>)}</div>
    {dicts.length>1&&<p>{data.shared_documents==null?"Recalcule para obter o cruzamento entre dicionários.":formatNumber(data.shared_documents)+" textos com termos de "+(dicts.length===2?"ambos os dicionários.":"pelo menos dois dicionários.")}</p>}
    <div className="matrix-scroll"><table className="matrix"><caption>Textos com ao menos um termo por grupo · escala de 0 a 100%</caption>
      <thead><tr><th>Grupo</th>{dicts.map((d:any)=><th key={d.dictionary_name}>{d.dictionary_name}</th>)}</tr></thead>
      <tbody>{groups.map((g:any,i:number)=><tr key={g.dimension_value}><th>{String(g.dimension_value).split(" × ").map(researchLabel).join(" × ")}</th>
        {dicts.map((d:any)=>{const r=d.dimension_summary?.[i];if(!r)return <td key={d.dictionary_name}>—</td>;return <td key={d.dictionary_name}><span>{formatNumber(r.documents_with_term)} de {formatNumber(r.total_documents)} · {percent(r.frequency)}</span><meter min={0} max={1} value={r.frequency} aria-label={d.dictionary_name+" "+g.dimension_value}/></td>})}</tr>)}</tbody></table></div>
  </>;
}
