"use client";
import {api} from "@/lib/api";
import { ScrollableRegion } from "./scrollable-region";
import {CrossTable,TimeBreakdown,Occurrences,periodLabel} from './research-panels';
import {TopicCrossing} from "./topic-panels";
import {completeTable,formHint,PanelTools,DictionarySummary,percent} from "./panel-tools";
import {TopicDiagnostics} from "./topic-diagnostics";
import ResultIntegrity from './result-integrity';
import {scalingQuality} from '@/lib/result-quality';
import { useState, useEffect, type ReactNode } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  AreaChart,
  Area,
  ReferenceLine,
} from "recharts";
import { Maximize2, Minimize2, Search } from "lucide-react";
import { dimensionNames as names, formatNumber } from "@/lib/result-export";
import NetworkChart from "./network-chart";
import {researchLabel} from "@/lib/research-labels";

function Card({
  id,
  title,
  caption,
  wide = false,
  children,
}: {
  id: string;
  title: string;
  caption?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <section
      data-chart-id={id}
      data-chart-title={title}
      data-chart-caption={caption || ""}
      className={`chart-card ${wide ? "chart-wide" : ""} ${expanded ? "chart-expanded" : ""}`}
    >
      <div className="chart-heading">
        <div>
          <h3>{title}</h3>
          {caption && <p>{caption}</p>}
        </div>
        <button
          className="icon-button"
          aria-label={(expanded ? "Reduzir " : "Ampliar ") + title}
          aria-pressed={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
        </button>
      </div>
      {children}
      <PanelTools id={id} title={title}/>
    </section>
  );
}
function axisLabelLines(label: string) {
  const lines: string[] = [];
  let line = "";
  for (const word of label.match(/\S{1,18}/gu) || []) {
    if (line && line.length + word.length + 1 > 18) {
      lines.push(line);
      line = "";
    }
    line = line ? line + " " + word : word;
  }
  return [...lines, line];
}

function countCaption(count: number, limit: number, singular: string, plural: string) {
  if (count === 1) return "1 " + singular;
  return (count > limit ? limit + " de " : "") + formatNumber(count) + " " + plural;
}

function Bars({
  rows,
  limit = 12,
  signed = false, ordered=false, unit="Quantidade", base,
  onSelect,
}: {
  rows: { name: string; value: number; key?:string; forms?:Record<string,number> }[];
  limit?: number;
  signed?: boolean; ordered?:boolean;unit?:string;base?:number;
  onSelect?: (key: string, label: string) => void;
}) {
  const sorted = ordered?rows:[...rows].sort((a, b) => b.value - a.value);
  const [tablePage,setTablePage]=useState(0);
  const currentPage=Math.min(tablePage,Math.max(0,Math.ceil(sorted.length/20)-1));
  const shown = sorted.slice(0, limit);
  const rowHeight = Math.max(34, ...shown.map(row => axisLabelLines(row.name).length * 14 + 8));
  return (
    <>
      <div
        className="bars-container"
        style={{ height: Math.max(220, shown.length * rowHeight + 40) }}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={shown}
            layout="vertical"
            margin={{ left: 0, right: base?108:48, top: 8, bottom: unit==='Ocorrências'?16:0 }}
            barSize={15}
          >
            <CartesianGrid
              strokeDasharray="3 4"
              horizontal={false}
              stroke="#e8edf4"
            />
            <XAxis
              type="number" label={unit==="Ocorrências"?{value:unit,position:"insideBottom",offset:-8}:undefined}
              axisLine={false}
              tickLine={false}
              tick={{ fill: "#65738a", fontSize: 11 }}
              tickFormatter={formatNumber}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={150}
              axisLine={false}
              tickLine={false}
              interval={0}
              tick={({ x, y, payload }) => {
                const label = String(payload.value);
                const lines = axisLabelLines(label);
                return <text x={x} y={y} textAnchor="end" fill="#35435d" fontSize={12} fontFamily="monospace" role="img" aria-label={label}>
                  <title>{formHint(shown.find(r=>r.name===label)?.forms)||label}</title>
                  {lines.map((line, i) => <tspan key={i} x={x} dy={i === 0 ? 4 - (lines.length - 1) * 7 : 14}>{line}</tspan>)}
                </text>;
              }}
            />
            <Tooltip
              cursor={{ fill: "#f1f3fa" }}
              contentStyle={{
                border: "1px solid #e0e5ef",
                borderRadius: 10,
                fontSize: 12,
              }}
              formatter={(v: any,_name:any,item:any) => [
                [formatNumber(Number(v)),formHint(item.payload?.forms)].filter(Boolean).join(" · "),
                signed ? "Posição" : unit,
              ]}
            />
            {signed && <ReferenceLine x={0} stroke="#8a96aa" />}
            <Bar
              onClick={(entry: any) => {
                const row = entry.payload ?? entry;
                onSelect?.(row.key ?? row.name, row.name);
              }}
              cursor={onSelect ? "pointer" : "default"}
              dataKey="value"
              fill={signed ? "#238b84" : "#186f66"}
              radius={[0, 4, 4, 0]}
              isAnimationActive={false}
              label={{
                position: "right",
                fill: "#52617b",
                fontSize: 11,
                formatter: (n:any)=>formatNumber(n)+(base?" ("+percent(n/base)+")":""),
              }}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      {rows.length > limit && (
        <p className="chart-caption">
          {limit} de {rows.length} itens, ordenados por valor. CSV e JSON
          incluem todos.
        </p>
      )}
      <details className="chart-data-table">
        <summary>
          {onSelect
            ? "Consultar valores e abrir textos"
            : "Consultar valores em tabela"}
        </summary>
        <ScrollableRegion className="result-table-scroll" label="Distribuição de tópicos">
          <table ref={completeTable(()=>sorted.map(r=>({Item:r.name,[signed?"Posição":unit]:r.value,...(base?{Percentual:percent(r.value/base)}:{}),...(r.forms?{Formas:formHint(r.forms)}:{})})))}>
            <thead>
              <tr>
                <th>Item</th>
                <th>{signed ? "Posição" : unit}</th>
                {onSelect && <th>Explorar</th>}
              </tr>
            </thead>
            <tbody>
              {sorted.slice(currentPage*20,currentPage*20+20).map((r, i) => (
                <tr key={r.name + i}>
                  <th title={formHint(r.forms)}>{r.name}</th>
                  <td>{formatNumber(r.value)}{base?" ("+percent(r.value/base)+")":""}</td>
                  {onSelect && (
                    <td>
                      <button
                        className="text-button"
                        disabled={r.name === "(ausente)"}
                        onClick={() => onSelect(r.key ?? r.name, r.name)}
                      >
                        Ver textos de {r.name}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollableRegion>
        <div className="table-pager"><span>{sorted.length} {sorted.length === 1 ? "valor" : "valores"} · página {currentPage+1}</span><button disabled={!currentPage} onClick={()=>setTablePage(currentPage-1)}>Valores anteriores</button><button disabled={(currentPage+1)*20>=sorted.length} onClick={()=>setTablePage(currentPage+1)}>Próximos valores</button></div>
      </details>
    </>
  );
}
function WordCloud({ terms,onSelect }: { terms: any[];onSelect?:(term:string)=>void }) {
  const shown = terms.slice(0, 45);
  const max = Math.max(1, ...shown.map((t) => t.frequency));
  const rows: { items: any[]; width: number; height: number }[] = [];
  let row = { items: [] as any[], width: 0, height: 0 };
  for (const t of shown) {
    const size = 15 + 29 * Math.sqrt(t.frequency / max),
      width = Math.min(510, String(t.term).length * size * 0.55 + 20);
    if (row.width + width > 540 && row.items.length) {
      rows.push(row);
      row = { items: [], width: 0, height: 0 };
    }
    row.items.push({ ...t, size, width });
    row.width += width;
    row.height = Math.max(row.height, size + 18);
  }
  if (row.items.length) rows.push(row);
  let y = 25;
  const height = Math.max(280, rows.reduce((a, r) => a + r.height, 0) + 40);
  return (
    <svg
      data-export-svg
      viewBox={`0 0 600 ${height}`}
      role={onSelect ? "group" : "img"}
      aria-label="Nuvem dos termos mais frequentes"
      className="cloud-svg"
    >
      {rows.map((r, i) => {
        let x = (600 - r.width) / 2;
        const baseline = y + r.height - 12;
        y += r.height;
        return (
          <g key={i}>
            {r.items.map((t, j) => {
              const px = x;
              x += t.width;
              return (
                <text
                  key={t.term}
                  role={onSelect?"button":undefined}
                  tabIndex={onSelect?0:undefined}
                  onClick={()=>onSelect?.(t.term)}
                  onKeyDown={(event)=>{if(onSelect&&(event.key==="Enter"||event.key===" ")){event.preventDefault();onSelect(t.term);}}}
                  x={px + t.width / 2}
                  y={baseline}
                  textAnchor="middle"
                  textLength={t.width - 20}
                  lengthAdjust="spacingAndGlyphs"
                  fontSize={t.size}
                  fontWeight="600"
                  fill="#176359"
                >
                  <title>
                    {t.term}: {t.frequency} {formHint(t.forms)}
                  </title>
                  {t.term}
                </text>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}
function ResultTable({
  columns,
  rows,
}: {
  columns: [string, string][];
  rows: any[];
}) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const filtered = rows.filter((r) =>
    columns.some(([key]) =>
      String(r[key] ?? "")
        .toLocaleLowerCase()
        .includes(search.toLocaleLowerCase()),
    ),
  );
  const shown = filtered.slice(page * 20, page * 20 + 20);
  return (
    <>
      <label className="table-search">
        <Search size={16} />
        <input
          aria-label="Buscar nesta tabela"
          placeholder="Filtrar linhas…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(0);
          }}
        />
      </label>
      <ScrollableRegion className="result-table-scroll" label="Distribuição no corpus">
        <table ref={completeTable(()=>filtered.map(r=>Object.fromEntries(columns.map(([k,title])=>[title,r[k]]))))}>
          <thead>
            <tr>
              {columns.map(([key, title]) => (
                <th key={key}>{title}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((r, i) => (
              <tr key={i}>
                {columns.map(([key]) => (
                  <td
                    key={key}
                    className={typeof r[key] === "number" ? "numeric" : ""}
                  >
                    {typeof r[key] === "number"
                      ? formatNumber(r[key])
                      : String(r[key] ?? "—")}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!shown.length && (
          <p className="table-empty">Nenhuma linha corresponde à busca.</p>
        )}
      </ScrollableRegion>
      <div className="table-pager">
        <span>{filtered.length.toLocaleString("pt-BR")} linhas</span>
        <button disabled={!page} onClick={() => setPage(page - 1)}>
          Anterior
        </button>
        <span>
          {page + 1} / {Math.max(1, Math.ceil(filtered.length / 20))}
        </span>
        <button
          disabled={(page + 1) * 20 >= filtered.length}
          onClick={() => setPage(page + 1)}
        >
          Próxima
        </button>
      </div>
    </>
  );
}
export type ExploreSelection = {
  pair?:string;dictionary?:string;dimension: string;
  value: string;
  label: string;
};
export default function ResultCharts({
  data,
  onExplore,
  onIgnoreTerm,
  initialView = {}, onViewChange,
}: {
  data: any;
  onExplore?: (selection: ExploreSelection) => void;
  onIgnoreTerm?:(term:string)=>void;
  initialView?: any; onViewChange?: (view:any)=>void;
}) {
  const [limit, setLimit] = useState([12,20,30].includes(initialView.limit)?initialView.limit:12);
  const [dimension, setDimension] = useState(() => {
    const saved = initialView.dimension;
    const filter = data.applied_filters?.[saved];
    const restricted = Array.isArray(filter) ? filter.length > 0 : filter != null && filter !== "";
    return typeof saved === "string" && !restricted ? saved : "";
  });
  const [showMissing,setShowMissing]=useState(false);
  const [network,setNetwork] = useState(initialView.network||{});
  useEffect(()=>{onViewChange?.({limit,dimension,network});},[limit,dimension,network,onViewChange]);
  const visibleValues=(dimension:string,values:any)=>Object.entries(values||{}).filter(([name])=>(showMissing||name!=="(ausente)")&&!(dimension==="layer3"&&name.toUpperCase()==="ABSTAIN"));
  const counts = Object.entries(data.counts || {}).filter(([dimension,v]) => dimension!=="author" && !(dimension==="layer1"&&Object.keys(v||{}).filter(k=>k!=="(ausente)").length<=1) && visibleValues(dimension,v).length>0);
  const free = counts.filter(([key]) => ![].concat(data.applied_filters?.[key] ?? []).length);
  const current = counts.find(([key]) => key === dimension) || free.find(([k])=>k===data.cross_dimensions?.[0]) || free[0] || counts[0];
  const [inverted,setInverted]=useState(false);
  const terms = [...(data.analysis_type==='dictionary'?[]:data.terms || [])].filter(t=>typeof t==='object').sort(
    (a, b) => b.frequency - a.frequency,
  );
  const filteredTerms = terms;
  const [hideOutliers,setHideOutliers]=useState(false);
  const exclude=hideOutliers&&data.analysis_type==="bertopic";
  const plotted=(data.topics||[]).filter((t:any)=>!exclude||Number(t.id??t.topic_id)!==-1);
  const size=plotted.reduce((n:number,t:any)=>n+t.count,0);
  const [legacy,setLegacy]=useState<any>();
  useEffect(()=>{
    setLegacy(undefined);
    if(data.analysis_type!=="concordance"||data.occurrence_summary||!data.indexed_occurrences)return;
    let live=true;
    api("/analyses/"+data.analysis_id+"/occurrences?summary=true&page_size=1").then(r=>{if(live)setLegacy(r.occurrence_summary)}).catch(()=>{if(live)setLegacy(null)});
    return ()=>{live=false};
  },[data.analysis_id,data.analysis_type,data.indexed_occurrences,data.occurrence_summary]);
  const summary=data.occurrence_summary||legacy;
  return (
    <>
      <div className="visual-toolbar">
        <div>
          <h2 tabIndex={-1}>Explore os resultados</h2>
          <p>Amplie os painéis e consulte os valores sem perder o contexto.</p>
        </div>
        <label>
          Itens por gráfico
          <select
            value={limit}
            onChange={(e) => setLimit(Number(e.target.value))}
          >
            {[12, 20, 30].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        {(Object.values(data.counts||{}).some((values:any)=>Object.prototype.hasOwnProperty.call(values,"(ausente)")) || data.time_breakdown?.some((row:any)=>row.value === "(ausente)"))&&<label><input type="checkbox" checked={showMissing} onChange={(event)=>setShowMissing(event.target.checked)}/> Incluir valores ausentes</label>}
      </div>
      <div className="result-charts">
        {data.identity_audit && <Card id="identity-audit" title="Qualidade da identificação dos perfis" caption="Diagnóstico dos identificadores armazenados"><p>{data.identity_audit.native_id_nodes} perfis com ID nativo · {data.identity_audit.fallback_nodes} dependem de identificação por nome.</p><p>{data.identity_audit.note}</p><p>{data.identity_audit.shared_labels?.length||0} nomes compartilhados por perfis distintos. Os identificadores estão preservados no JSON.</p></Card>}
        {data.time_series?.length>0 && !data.date_timezone && <p>Série histórica com o fuso da execução original. Reconfigure para gerar datas no fuso de São Paulo.</p>}
        {data.time_series?.length > 0 && (
          <Card
            id="temporal"
            title="Evolução no tempo"
            caption={`${data.time_series.length} períodos · volume de documentos`}
          >
            <div style={{ height: 300 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  onClick={(state: any) => {
                    if (state?.activeLabel && onExplore)
                      onExplore({
                        dimension: "period",
                        value: String(state.activeLabel),
                        label: "Período: " + state.activeLabel,
                      });
                  }}
                  data={data.time_series}
                  margin={{ top: 20, left: 0, right: 16, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 4"
                    vertical={false}
                    stroke="#e7ebf2"
                  />
                  <XAxis
                    label={{value:"Período",position:"insideBottom",offset:-2}} height={48} dataKey="period" tickFormatter={periodLabel}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={32}
                    tick={{ fontSize: 11, fill: "#65738a" }}
                  />
                  <YAxis label={{value:"Documentos",angle:-90,position:"insideLeft"}} width={76}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={formatNumber}
                    tick={{ fontSize: 11, fill: "#65738a" }}
                  />
                  <Tooltip
                    formatter={(v: any) => [
                      formatNumber(Number(v)),
                      "Documentos",
                    ]}
                    contentStyle={{ borderRadius: 10, borderColor: "#e0e5ef" }}
                  />
                  <Area
                    type="linear"
                    dataKey="count"
                    stroke="#1b6f67"
                    fill="#dcece6"
                    strokeWidth={2.5}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <details className="chart-data-table">
              <summary>Consultar períodos e abrir textos</summary>
              <ScrollableRegion className="result-table-scroll" label="Totais do resultado">
                <table>
                  <thead>
                    <tr>
                      <th>Período</th>
                      <th>Documentos</th>
                      {onExplore && <th>Explorar</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {data.time_series.map((r: any) => (
                      <tr key={r.period}>
                        <th>{periodLabel(r.period)}</th>
                        <td>{formatNumber(r.count)}</td>
                        {onExplore && (
                          <td>
                            <button
                              className="text-button"
                              onClick={() =>
                                onExplore({
                                  dimension: "period",
                                  value: r.period,
                                  label: "Período: " + r.period,
                                })
                              }
                            >
                              Ver textos de {r.period}
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollableRegion>
            </details>
          </Card>
        )}
        {!current && counts.length>0 && <p>Todas as dimensões disponíveis estão filtradas. Consultar distribuição: {counts.map(([key])=><button key={key} onClick={()=>setDimension(key)}>{names[key]||key}</button>)}</p>}
        {data.time_breakdown?.length>0&&<Card wide id="time-breakdown" title="Série temporal por grupo" caption="Percentuais usam todos os documentos do período. Categorias podem se sobrepor."><TimeBreakdown data={data} showMissing={showMissing}/></Card>}
        {current && (
          <Card
            id="distribution"
            title={`Distribuição · ${names[current[0]] || current[0]}`}
            caption={current[0]==="layer3"?"Níveis em ordem de hostilidade · percentual entre os níveis exibidos":`Até ${limit} valores · ordenação por quantidade`}
          >
            <div
              className="dimension-tabs"
              role="group"
              aria-label="Dimensão da distribuição"
            >
              {counts.map(([key]) => (
                <button
                  key={key}
                  aria-pressed={current[0] === key}
                  className={current[0] === key ? "active" : ""}
                  onClick={() => setDimension(key)}
                >
                  {names[key] || key}
                </button>
              ))}
            </div>
            <Bars
              key={current[0]} ordered={current[0]==="layer3"}
              base={current[0]==="layer3"?visibleValues(current[0],current[1]).reduce((n,[,v])=>n+Number(v),0):undefined}
              onSelect={
                onExplore &&
                [
                  "platform",
                  "collection",
                  "layer1",
                  "layer2","layer3","layer4",
                ].includes(current[0])
                  ? (value) => {
                      if (value !== "(ausente)")
                        onExplore({
                          dimension: current[0],
                          value,
                          label:
                            (names[current[0]] || current[0]) + ": " + researchLabel(value),
                        });
                    }
                  : undefined
              }
              rows={visibleValues(current[0],current[1]).sort(([a],[b])=>current[0]==="layer3"?a.localeCompare(b):0).map(
                ([name, value]) => ({ key:name, name:current[0]==="layer3"?({N1:"Preconceito implícito",N2:"Hostilidade explícita",N3:"Exclusão moral",N4:"Incitação à violência",N5:"Extermínio"} as Record<string,string>)[name]||researchLabel(name):researchLabel(name), value: Number(value) }),
              )}
              limit={limit}
            />
          </Card>
        )}
        {terms.length > 0 && (
          <>
            <Card
              id="word-cloud"
              title="Palavras em destaque"
              caption={`${Math.min(45,terms.length)} de ${terms.length} · tamanho proporcional à raiz da frequência`}
            >
              <WordCloud terms={filteredTerms} onSelect={onIgnoreTerm} />
            </Card>
            <Card
              id="term-frequency"
              title="Frequência dos termos"
              caption={`${countCaption(terms.length,limit,"termo","termos")} por frequência`}
            >
              <p>Cada ocorrência conta, inclusive repetições no mesmo texto.</p>
              <Bars unit="Ocorrências"
                onSelect={
                  onIgnoreTerm || (onExplore
                    ? (value) =>
                        onExplore({
                          dimension: "keyword",
                          value,
                          label: "Texto contém: " + value,
                        })
                    : undefined)
                }
                rows={filteredTerms.map((t) => ({ name: t.term, value: t.frequency, forms:t.forms }))}
                limit={limit}
              />
            </Card>
          </>
        )}
        {!!data.topics?.length && <>
          {data.topic_diagnostics && <Card wide id="topic-diagnostics" title="Diagnóstico dos tópicos">
            <TopicDiagnostics quality={data.topic_diagnostics} data={data} onInspect={id=>onExplore?.({dimension:"topic",value:String(id),label:data.topics.find((t:any)=>t.id===id)?.algorithmic_topic})}/>
          </Card>}
          {data.analysis_type==="bertopic"&&data.topics.some((t:any)=>Number(t.id??t.topic_id)===-1)&&<label className="radar-check chart-wide"><input type="checkbox" checked={exclude} onChange={e=>setHideOutliers(e.target.checked)}/>Ocultar “Sem tópico” nos gráficos e recalcular percentuais</label>}
          <Card wide id="topics" title="Documentos por tópico" caption={(exclude?"Documentos com tópico: ":"Documentos elegíveis: ")+formatNumber(size)}>
            <div className="matrix-scroll"><table className="matrix"><thead><tr><th>Tópico</th><th>Documentos</th><th>Proporção</th></tr></thead>
            <tbody>{[...plotted].sort((a,b)=>b.count-a.count).map((t:any)=><tr key={t.id??t.topic_id}><th><button className="text-button" aria-label={"Ver textos de "+t.algorithmic_topic} onClick={()=>onExplore?.({dimension:"topic",value:String(t.id??t.topic_id),label:t.algorithmic_topic})}>{t.algorithmic_topic}</button></th><td>{formatNumber(t.count)}</td><td>{percent((t.count/(size||1)))}<meter aria-label={t.algorithmic_topic} value={(t.count/(size||1))} max={1}/></td></tr>)}</tbody></table></div>
          </Card>
          {Object.entries(data.topic_crossings||{}).map(([dim,rows])=>Array.isArray(rows)&&rows.length>0&&<Card wide key={dim} id={"topic-"+dim} title={"Tópicos por "+({platform:"plataforma",layer2:"tipo de preconceito",day:"dia"} as any)[dim]}><TopicCrossing key={String(exclude)} data={{...data,topics:plotted,exclude}} dimension={dim} rows={rows.filter(r=>!exclude||Number(r.topic_id)!==-1)}/></Card>)}
        </>}
        {data.analysis_type === 'concordance' && (
          <>
          <Card
            id="concordance"
            title={`Concordância · “${data.target_term}”`}
            caption={`${formatNumber(data.total_matches)} ocorrências em ${formatNumber(data.documents_with_target??0)} textos · janela de ±${data.window} palavras`}
          >
            {summary&&<p><strong>Por forma no recorte</strong> · {Object.entries(summary.forms).map(([form,n])=>form+": "+formatNumber(Number(n))).join(" · ")}</p>}
            {legacy===null&&<p>Resumo por forma indisponível para esta execução.</p>}
            <Occurrences data={data}/>
          </Card>
          {summary&&(["day","platform","layer2"] as const).map(key=>{
            const rows=Object.entries(summary[key]||{}).sort(([a],[b])=>a.localeCompare(b)).map(([value,n])=>({name:key==="day"?periodLabel(value):researchLabel(value),value:Number(n)}));
            return rows.length>0&&<Card key={key} id={"occ-"+key} title={"Ocorrências por "+({day:"dia",platform:"plataforma",layer2:"tipo de preconceito"})[key]} caption={key==="layer2"?"Uma ocorrência pode ter vários tipos.":"Todas as formas no recorte."}>
              {key==="day"?<>
                <ResponsiveContainer width="100%" height={290}><AreaChart data={rows.filter(r=>r.name!=="Sem data")} margin={{bottom:24,left:12}}>
                  <XAxis dataKey="name" label={{value:"Dia",position:"insideBottom",offset:-12}}/>
                  <YAxis allowDecimals={false} label={{value:"Ocorrências",angle:-90,position:"insideLeft"}}/>
                  <Tooltip/><Area type="linear" name="Ocorrências" dataKey="value" stroke="#10655e" fill="#bde6dc" dot isAnimationActive={false}/>
                </AreaChart></ResponsiveContainer>
                <details><summary>Consultar ocorrências por data</summary><ResultTable rows={rows} columns={[["name","Dia"],["value","Ocorrências"]]}/></details>
              </>:<Bars unit="Ocorrências" rows={rows} limit={limit}/>}
            </Card>
          })}
          <Card id="collocations" title="Colocações" caption="A frequência mede ocorrências na janela. O logDice mede a associação por documentos.">
            <ResultTable rows={data.collocates||[]} columns={[["term","Palavra"],["frequency","Ocorrências"],["logdice","logDice"]]}/>
          </Card>
          </>
        )}
        {data.analysis_type === 'dictionary' && (
          <>
          <Card wide id="prevalence" title="Proporção de textos por grupo"><DictionarySummary data={data}/></Card>
          {(data.dictionaries || [data]).map((dict:any,index:number)=>{
            const found=(dict.results||[]).filter((r:any)=>r.total_count>0);
            const rows=(dict.results||[]).flatMap((r:any)=>(r.by_dimension||[]).map((g:any)=>({...g,term:r.term,group:researchLabel(g.dimension_value),percent:formatNumber(100*g.documents_with_term/g.total_documents)+"%"})));
            return <Card key={index} wide id={"dictionary-"+index} title={dict.dictionary_name || dict.name || "Dicionário temático"} caption={"Termos pesquisados: "+(dict.results?.length||0)+" · Com ocorrência: "+found.length}>
              <p>As barras contam ocorrências, incluindo repetições no mesmo texto.</p>
              {found.length<(dict.results?.length||0)&&<p>Sem ocorrência: {dict.results.filter((r:any)=>!r.total_count).map((r:any)=>r.term).join(", ")}</p>}
              {!found.length?<p role="status">Nenhuma ocorrência. Confira a grafia e os separadores dos termos.</p>:<Bars unit="Ocorrências" onSelect={term=>onExplore?.({dimension:"dictionary",dictionary:dict.dictionary_name,value:term,label:term})} rows={dict.results.map((r:any)=>({name:r.term,value:r.total_count}))} limit={limit}/>}
              <details><summary>Consultar contagens e proporções por grupo</summary><ResultTable rows={rows} columns={[["term","Termo"],["group",names[dict.dimension || data.dimension]||"Grupo"],["count",data.dictionaries?"Ocorrências":"Contagem registrada"],["documents_with_term","Textos com o termo"],["total_documents","Textos do grupo"],["percent","% de textos com o termo"]]}/></details>
            </Card>
          })}
          </>
        )}
        {data.analysis_type === 'contrast' && (
          <>
          <Card
            id="contrast"
            title={`Contraste · "${data.label_a}" × "${data.label_b}"`}
            caption={`${data.docs_a} docs × ${data.docs_b} docs · ${data.results.length} palavras-chave`}
          >
            <div className="contrast-results">
              {data.results.map((r: any) => (
                <div key={r.term} className="contrast-row">
                  <strong>{r.term}</strong>
                  <span className="contrast-stats">
                    {r.label_a}: {r.prop_a} · {r.label_b}: {r.prop_b}
                  </span>
                  <span className={`contrast-diff ${r.more_in === data.label_a ? 'pos-a' : r.more_in === data.label_b ? 'pos-b' : 'eq'}`}>
                    {r.difference > 0 ? '▲' : r.difference < 0 ? '▼' : '—'} {Math.abs(r.difference).toFixed(4)}
                  </span>
                </div>
              ))}
            </div>
          </Card>
          </>
        )}
        <ResultIntegrity data={data}/>
        {data.positions?.length > 0 && scalingQuality(data)?.status!=='invalid' && (
          <Card
            id="positions"
            title="Posições estimadas"
            caption={`${countCaption(data.positions.length,limit,"unidade","unidades")} · sem interpretação automática dos extremos`}
          >
            {data.analysis_type==="wordfish"&&<label><input type="checkbox" checked={inverted} onChange={e=>setInverted(e.target.checked)}/> Inverter escala na visualização</label>}
            <Bars
              rows={data.positions.map((p: any) => ({
                name: p.label || p.unit,
                value: (inverted?-1:1)*p.position,
              }))}
              limit={limit}
              signed
            />
          </Card>
        )}
        {!!data.nodes?.length && (
          <Card
            id="network"
            title={
              data.directed
                ? "Rede de interação social"
                : "Relações entre palavras"
            }
            wide
          >
            <NetworkChart onPair={(value,pair)=>onExplore?.({dimension:"lexical",value,pair,label:value+" + "+pair})} data={data} initialView={network} onViewChange={setNetwork} onIgnoreTerm={onIgnoreTerm}/>
          </Card>
        )}
        {data.coverage?.status && !(data.analysis_type==="dictionary"&&data.coverage.status==="complete") && <Card id="corpus-coverage" title="Cobertura do recorte"><p>{data.coverage.status==="complete" ? `${formatNumber(data.coverage.processed)} de ${formatNumber(data.coverage.eligible)} documentos processados.` : `Execução anterior: ${formatNumber(data.coverage.processed)} documentos processados. A cobertura integral não foi verificada; reconfigure para consultar todo o recorte.`}</p>{data.coverage.second&&<p>Segundo recorte: {formatNumber(data.coverage.second.processed)} de {formatNumber(data.coverage.second.eligible)} documentos.</p>}</Card>}
        {data.coverage && data.directed && (
          <Card
            id="coverage"
            title="Cobertura das interações"
            caption="O que foi possível resolver na hierarquia"
          >
            <div className="coverage-metrics">
              {[
                ["Documentos no recorte", data.coverage.selected_documents],
                [
                  "Com interação válida",
                  data.coverage.documents_with_interaction,
                ],
                ["Sem vínculo utilizável", data.coverage.excluded_documents],
                [
                  "Pai fora do recorte",
                  data.coverage.interactions_with_parent_outside_corpus,
                ],
              ].map(([label, n]) => (
                <div key={String(label)}>
                  <strong>{formatNumber(Number(n))}</strong>
                  <span>{label}</span>
                </div>
              ))}
            </div>
            {Object.entries(data.coverage.exclusions || {}).map(
              ([key, value]) => (
                <p className="exclusion-line" key={key}>
                  <span>
                    {(
                      {
                        no_parent: "Sem registro-pai",
                        parent_not_found: "Pai não encontrado",
                        self_parent: "Referência a si mesmo",
                        cross_platform_parent: "Plataforma incompatível",
                        conflicting_parent_reference:
                          "Referência-pai conflitante",
                        missing_actor: "Autor ausente",
                        missing_edge: "Vínculo ausente",
                      } as any
                    )[key] || key}
                  </span>
                  <strong>{formatNumber(Number(value))}</strong>
                </p>
              ),
            )}
          </Card>
        )}
        {data.contingency?.length > 0 && (
          <Card
            id="crossings"
            title="Cruzamento de dimensões"
            caption="Um documento multirrótulo pode participar de várias combinações"
            wide
          >
            <CrossTable data={data}/>
          </Card>
        )}
        {data.directed && data.nodes?.length > 0 && (
          <Card
            id="centrality"
            title="Perfis e centralidade"
            caption="Ordenação pelo grau ponderado · não implica influência causal"
            wide
          >
            <ResultTable
              rows={[...data.nodes]
                .sort((a, b) => b.weighted_degree - a.weighted_degree)
                .map((n) => ({ ...n, profile: n.label || n.id }))}
              columns={[
                ["profile", "Perfil"],
                ["platform", "Plataforma"],
                ["in_degree", "Entrada"],
                ["out_degree", "Saída"],
                ["weighted_degree", "Grau ponderado"],
              ]}
            />
          </Card>
        )}
      </div>
      <aside className="scientific-note" aria-label="Limite de interpretação">Contagens e associações não estabelecem causalidade.</aside>
      {!!data.notes?.length && (
        <details className="method-notes">
          <summary>Notas de interpretação e limites</summary>
          <ul>{data.notes.map((note: string, i: number) => <li key={i}>{note}</li>)}</ul>
        </details>
      )}
    </>
  );
}
