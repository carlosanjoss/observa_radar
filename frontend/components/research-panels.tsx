"use client";
import {completeTable} from "./panel-tools";
import { ScrollableRegion } from "./scrollable-region";
import { useEffect, useMemo, useState } from "react";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip } from "recharts";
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
  const [mode,setMode]=useState("count");
  const [sort,setSort]=useState({key:"total",dir:-1});
  const total=[...cols.values()].reduce((a,b)=>a+b,0);
  const sum=(row:Map<string,number>)=>[...row.values()].reduce((a,b)=>a+b,0);
  const share=(n:number,base:number)=>base?n/base:0;
  const format=(value:number)=>mode==="count"?formatNumber(value):(value*100).toLocaleString("pt-BR",{minimumFractionDigits:1,maximumFractionDigits:1})+"%";
  const keys=[...cols.keys()].sort((a,b)=>cols.get(b)!-cols.get(a)!);
  const cell=(row:Map<string,number>,key:string)=>{
    const n=key==="total"?sum(row):row.get(key)||0;
    return mode==="count"?n:share(n,mode==="row"?sum(row):mode==="column"&&key!=="total"?cols.get(key)!:total);
  };
  const ordered=[...matrix].sort(([k,a],[l,b])=>sort.dir*(sort.key==="name"?researchLabel(k).localeCompare(researchLabel(l),"pt-BR"):cell(a,sort.key)-cell(b,sort.key))||k.localeCompare(l));
  const header=(k:string,label:string)=><th key={k} scope="col" aria-sort={sort.key===k?(sort.dir===1?"ascending":"descending"):"none"}><button onClick={()=>setSort({key:k,dir:sort.key===k?-sort.dir:k==="name"?1:-1})}>{label} {sort.key===k?(sort.dir===1?"↑":"↓"):"↕"}</button></th>;
  const max=Math.max(1,...data.contingency.map((v:any)=>v.count));
  return <><label>Mostrar valores <select value={mode} onChange={e=>setMode(e.target.value)}>
    <option value="count">Contagem</option><option value="row">% por linha</option><option value="column">% por coluna</option><option value="all">% do total</option>
  </select></label>
  <ScrollableRegion className="result-table-scroll" label="Cruzamento de dimensões"><table className="matrix"><caption>{dimensionNames[d1]} × {dimensionNames[d2]}. As porcentagens usam atribuições. Um texto pode contribuir em várias células.</caption>
    <thead><tr>{header("name",dimensionNames[d1])}{keys.map(k=>header(k,researchLabel(k)))}{header("total","Total de atribuições")}</tr></thead>
    <tbody>{ordered.map(([k,row])=><tr key={k}><th scope="row">{researchLabel(k)}</th>{keys.map(c=>{
      const n=cell(row,c);
      return <td key={c} style={{backgroundColor:"rgba(15,134,119,"+(.48*(mode==="count"?n/max:n))+")"}}>{format(n)}</td>
    })}<td>{format(cell(row,"total"))}</td></tr>)}</tbody>
    <tfoot><tr><th>Total</th>{keys.map(k=><td key={k}>{format(cell(cols,k))}</td>)}<td>{format(cell(cols,"total"))}</td></tr></tfoot></table></ScrollableRegion></>
}

export function TimeBreakdown({data, showMissing}:{data:any;showMissing:boolean}) {
  const [dimension,setDimension] = useState("platform");
  const [percent,setPercent] = useState(false);
  const dimensions = Array.from(new Set<string>(data.time_breakdown.map((row:any)=>row.dimension)));
  const chosen = dimensions.includes(dimension) ? dimension : dimensions[0];
  const {labels,points,maximum} = useMemo(()=>{
    const counts = new Map<string,Map<string,number>>();
    const visible = new Set<string>();
    for (const row of data.time_breakdown) {
      if (row.dimension !== chosen || (!showMissing && row.value === "(ausente)") ||
          (chosen === "layer3" && String(row.value).toUpperCase() === "ABSTAIN")) continue;
      visible.add(row.value);
      const values = counts.get(row.period) || new Map();
      values.set(row.value,row.count);
      counts.set(row.period,values);
    }
    const labels = [...visible];
    let maximum = 0;
    const points = data.time_series.map((row:any)=>{
      const point: Record<string, string | number | null> = {period:periodLabel(row.period)};
      for (const [index,label] of labels.entries()) {
        const count = counts.get(row.period)?.get(label);
        const value = count == null || (percent && !row.count) ? null : percent ? 100*count/row.count : count;
        point["v"+index] = value;
        if (value != null) maximum = Math.max(maximum,value);
      }
      return point;
    });
    return {labels,points,maximum};
  },[data,chosen,percent,showMissing]);
  const colors = ["#185f71","#93401c","#504390","#2b6847","#8a316d","#745120"];
  const strokes = ["","6 3","2 4","9 4 2 4"];
  return <>
    <div className="chart-tools">
      <label>Separar por<select value={chosen} onChange={event=>setDimension(event.target.value)}>{dimensions.map(key=><option key={key} value={key}>{dimensionNames[key]}</option>)}</select></label>
      <label>Medida<select value={percent?"percent":"count"} onChange={event=>setPercent(event.target.value==="percent")}><option value="count">Documentos</option><option value="percent">% dos documentos do período</option></select></label>
    </div>
    {!labels.length ? <p className="empty-chart" role="status">Nenhuma categoria visível neste recorte. Inclua os valores ausentes para consultar a série, quando disponíveis.</p> :
      <>
        <div className="series-plot" data-visible-max={maximum} role="group" aria-label="Gráfico da série temporal por grupo">
          <ResponsiveContainer><LineChart data={points} margin={{top:12,right:18,bottom:16,left:4}}>
            <XAxis label={{value:"Período",position:"insideBottom",offset:-12}} dataKey="period" minTickGap={24} tickMargin={10}/>
            <YAxis label={{value:percent?"Textos (%)":"Documentos",angle:-90,position:"insideLeft"}} domain={[0,Math.max(1,maximum)]} allowDataOverflow allowDecimals={percent} tickFormatter={value=>formatNumber(value)+(percent?"%":"")} width={68}/>
            <Tooltip formatter={(value:any)=>formatNumber(Number(value))+(percent?"%":"")} />
            {labels.map((label,index)=><Line key={label} dataKey={"v"+index} name={researchLabel(label)} dot={points.length===1} activeDot={{r:4}} stroke={colors[index%colors.length]} strokeDasharray={strokes[index%strokes.length]} strokeWidth={2} isAnimationActive={false}/>)}
          </LineChart></ResponsiveContainer>
        </div>
        <ul className="series-legend" aria-label="Legenda da série temporal">
          {labels.map((label,index)=><li key={label}><svg viewBox="0 0 25 10" width="25" height="10" aria-hidden="true"><line x1="0" x2="25" y1="5" y2="5" stroke={colors[index%colors.length]} strokeDasharray={strokes[index%strokes.length]} strokeWidth="2"/></svg>{researchLabel(label)}</li>)}
        </ul>
        <details><summary>Consultar valores por período</summary><ScrollableRegion className="result-table-scroll" label="Valores por período"><table>
          <thead><tr><th scope="col">Período</th>{labels.map(label=><th scope="col" key={label}>{researchLabel(label)}</th>)}</tr></thead>
          <tbody>{points.map((point:any)=><tr key={point.period}><th scope="row">{point.period}</th>{labels.map((label,index)=><td key={label}>{point["v"+index]==null ? "—" : formatNumber(point["v"+index])+(percent?"%":"")}</td>)}</tr>)}</tbody>
        </table></ScrollableRegion></details>
      </>}
  </>;
}

export function Occurrences({data}:{data:any}) {
  const [page,setPage]=useState(1),[platform,setPlatform]=useState(""),[order,setOrder]=useState("right");
  const [result,setResult]=useState<any>(null),[error,setError]=useState("");
  const [filters,setFilters]=useState({term:"",category:"",start:"",end:""});
  const [opened,setOpened]=useState<any>(null);
  const open=async(row:any)=>{
    setOpened({loading:true});
    try {
      const response=await api("/analyses/"+data.analysis_id+"/documents?document_id="+encodeURIComponent(row.document_id));
      setOpened(response.items[0]||{error:"Texto indisponível."});
    } catch(e:any){setOpened({error:e.message})}
  };
  const indexed=!!data.indexed_occurrences;
  function occurrenceUrl(index:number,limit:number){
    const query=new URLSearchParams({page:String(index),page_size:String(limit),order});
    for(const [key,value] of Object.entries({...filters,platform}))if(value)query.set(key,value);
    return "/analyses/"+data.analysis_id+"/occurrences?"+query;
  }
  async function allRows(){
    const items:any[]=indexed?[]:[...(data.examples||[])];
    if(indexed)for(let i=1;;i++){
      const r=await api(occurrenceUrl(i,100));
      items.push(...r.items);
      if(items.length>=r.total)break;
      if(!r.items.length)throw Error("Não foi possível obter a tabela completa.");
    }
    return items.map(r=>({Esquerda:r.left,Termo:r.term,Direita:r.right,Plataforma:r.platform,Data:r.created_at,Hostilidade:r.layer3}));
  }
  useEffect(()=>{
    let active=true;
    setResult(null);setError("");
    if(indexed){
      api(occurrenceUrl(page,20)).then(r=>{if(active)setResult(r)}).catch(e=>{if(active)setError(e.message)});
    }
    return ()=>{active=false};
  },[data.analysis_id,indexed,page,order,platform,filters]);
  const options=Array.from(new Set<string>([...(data.platforms||[]),...(data.examples||[]).map((x:any)=>x.platform)].filter(Boolean)));
  const rows=indexed?(result?.items||[]):(data.examples||[]).slice((page-1)*20,page*20);
  const total=indexed?(result?.total??0):(data.examples||[]).length;
  return <><p>Cada linha mostra uma ocorrência com até {data.window} palavras de cada lado.</p>
    {indexed?<div className="inline"><label>Plataforma <select value={platform} onChange={e=>{setPlatform(e.target.value);setPage(1)}}><option value="">Todas</option>{options.map(v=><option key={v}>{v}</option>)}</select></label>
    <label>Ordenar por <select value={order} onChange={e=>{setOrder(e.target.value);setPage(1)}}>{Object.entries({right:"Palavra à direita",left:"Palavra à esquerda",platform:"Plataforma",date:"Data",random:"Aleatória"}).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    {(["term","category","start","end"] as const).map(key=>{
      const change=(value:string)=>{setFilters({...filters,[key]:value});setPage(1)};
      return <label key={key}>{{term:"Termo",category:"Tipo de preconceito",start:"De",end:"Até"}[key]}
      {key==="term"||key==="category"?<select value={filters[key]} onChange={e=>change(e.target.value)}><option value="">Todos</option>
      {(key==="term"?data.target_terms||[]:data.categories||[]).map((v:string)=><option key={v} value={v}>{key==="term"?v:researchLabel(v)}</option>)}</select>:<input type="date" value={filters[key]} onChange={e=>change(e.target.value)}/>}</label>})}
    </div>:<p>Execução anterior: exemplos preservados. Reconfigure para pesquisar todas as ocorrências.</p>}
    {error?<p role="alert">{error}</p>:indexed&&!result?<p role="status">Consultando ocorrências…</p>:<><p>{rows.length?((page-1)*20+1)+"–"+((page-1)*20+rows.length):0} de {formatNumber(total)} ocorrências nesta seleção</p>
    <ScrollableRegion className="result-table-scroll" label="Ocorrências no corpus"><table ref={completeTable(allRows)}><thead><tr>{["Contexto esquerdo","Termo","Contexto direito","Plataforma","Data","Hostilidade"].map(v=><th key={v}>{v}</th>)}</tr></thead><tbody>{rows.map((r:any,i:number)=><tr key={i} style={{cursor:"pointer"}} onClick={()=>open(r)}><td style={{textAlign:"right"}}>{r.left}</td><th><button className="text-button" aria-label={"Abrir texto de "+r.term}>{r.term}</button></th><td>{r.right}</td><td>{r.platform||"—"}</td><td>{r.created_at?new Date(r.created_at).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"}):"—"}</td><td>{r.layer3||"—"}</td></tr>)}</tbody></table></ScrollableRegion>
    {opened && <dialog className="reading-drawer" aria-label="Texto completo" ref={el=>{if(el&&!el.open)el.showModal()}} onClose={()=>setOpened(null)}>
      <button className="text-button" onClick={()=>setOpened(null)}>Fechar</button>
      {opened.loading?"Carregando…":opened.error||<><h3>Texto completo · ID {opened.id}</h3><p>{opened.platform} · {opened.created_at?new Date(opened.created_at).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"}):"Sem data"}</p>
      <p>{[opened.layer2||[]].flat().map(researchLabel).join(", ")}{opened.layer3&&" · Hostilidade: "+opened.layer3}</p><p style={{whiteSpace:"pre-wrap"}}>{opened.text}</p></>}</dialog>}
    <div className="table-pager"><button disabled={page===1} onClick={()=>setPage(page-1)}>Anterior</button><button disabled={20*page>=total} onClick={()=>setPage(page+1)}>Ver mais ocorrências</button></div></>}</>;
}
