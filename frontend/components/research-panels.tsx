"use client";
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
  const percent=(n:number,d:number)=>d?formatNumber(100*n/d)+"%":"—";
  const total=[...cols.values()].reduce((a,b)=>a+b,0);
  return <ScrollableRegion className="result-table-scroll" label="Cruzamento de dimensões"><table><caption>{dimensionNames[d1]} × {dimensionNames[d2]}. Cada célula mostra a contagem e a porcentagem das atribuições da linha. Um documento pode contribuir em mais de uma célula.</caption>
    <thead><tr><th>{dimensionNames[d1]}</th>{[...cols.keys()].map(c=><th key={c}>{researchLabel(c)}</th>)}<th>Total de atribuições</th><th>% do total de atribuições</th></tr></thead>
    <tbody>{[...matrix].map(([k,row])=>{const sum=[...row.values()].reduce((a,b)=>a+b,0);return <tr key={k}><th>{researchLabel(k)}</th>{[...cols.keys()].map(c=><td key={c}>{formatNumber(row.get(c)||0)} ({percent(row.get(c)||0,sum)})</td>)}<td>{formatNumber(sum)}</td><td>{percent(sum,total)}</td></tr>})}</tbody>
    <tfoot><tr><th>Total</th>{[...cols].map(([k,n])=><td key={k}>{formatNumber(n)}</td>)}<td>{formatNumber(total)}</td><td>{percent(total,total)}</td></tr></tfoot></table></ScrollableRegion>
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
            <XAxis dataKey="period" minTickGap={24} tickMargin={10}/>
            <YAxis domain={[0,Math.max(1,maximum)]} allowDataOverflow allowDecimals={percent} tickFormatter={value=>formatNumber(value)+(percent?"%":"")} width={68}/>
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
    <ScrollableRegion className="result-table-scroll" label="Ocorrências no corpus"><table><thead><tr>{["Contexto esquerdo","Termo","Contexto direito","Plataforma","Data"].map(v=><th key={v}>{v}</th>)}</tr></thead><tbody>{rows.map((r:any,i:number)=><tr key={i}><td style={{textAlign:"right"}}>{r.left}</td><th>{r.term}</th><td>{r.right}</td><td>{r.platform||"—"}</td><td>{r.created_at?new Date(r.created_at).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"}):"—"}</td></tr>)}</tbody></table></ScrollableRegion>
    <div className="table-pager"><button disabled={page===1} onClick={()=>setPage(page-1)}>Anterior</button><button disabled={20*page>=total} onClick={()=>setPage(page+1)}>Ver mais ocorrências</button></div></>}</>;
}
