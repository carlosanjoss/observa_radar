"use client";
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
    </section>
  );
}
function Bars({
  rows,
  limit = 12,
  signed = false,
  onSelect,
}: {
  rows: { name: string; value: number }[];
  limit?: number;
  signed?: boolean;
  onSelect?: (name: string) => void;
}) {
  const sorted = [...rows].sort((a, b) => b.value - a.value);
  const [tablePage,setTablePage]=useState(0);
  const currentPage=Math.min(tablePage,Math.max(0,Math.ceil(sorted.length/20)-1));
  const shown = sorted.slice(0, limit);
  return (
    <>
      <div
        className="bars-container"
        style={{ height: Math.max(220, shown.length * 34 + 40) }}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={shown}
            layout="vertical"
            margin={{ left: 0, right: 30, top: 8, bottom: 0 }}
            barSize={15}
          >
            <CartesianGrid
              strokeDasharray="3 4"
              horizontal={false}
              stroke="#e8edf4"
            />
            <XAxis
              type="number"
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
              tick={{ fill: "#35435d", fontSize: 12 }}
              tickFormatter={(v) =>
                String(v).length > 22 ? String(v).slice(0, 20) + "…" : v
              }
            />
            <Tooltip
              cursor={{ fill: "#f1f3fa" }}
              contentStyle={{
                border: "1px solid #e0e5ef",
                borderRadius: 10,
                fontSize: 12,
              }}
              formatter={(v: any) => [
                formatNumber(Number(v)),
                signed ? "Posição" : "Quantidade",
              ]}
            />
            {signed && <ReferenceLine x={0} stroke="#8a96aa" />}
            <Bar
              onClick={(entry: any) => onSelect?.(entry.name)}
              cursor={onSelect ? "pointer" : "default"}
              dataKey="value"
              fill={signed ? "#238b84" : "#7760d7"}
              radius={[0, 4, 4, 0]}
              isAnimationActive={false}
              label={{
                position: "right",
                fill: "#52617b",
                fontSize: 11,
                formatter: formatNumber,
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
        <div className="result-table-scroll">
          <table>
            <thead>
              <tr>
                <th>Item</th>
                <th>{signed ? "Posição" : "Quantidade"}</th>
                {onSelect && <th>Explorar</th>}
              </tr>
            </thead>
            <tbody>
              {sorted.slice(currentPage*20,currentPage*20+20).map((r, i) => (
                <tr key={r.name + i}>
                  <th>{r.name}</th>
                  <td>{formatNumber(r.value)}</td>
                  {onSelect && (
                    <td>
                      <button
                        className="text-button"
                        disabled={r.name === "(ausente)"}
                        onClick={() => onSelect(r.name)}
                      >
                        Ver textos de {r.name}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="table-pager"><span>{sorted.length} valores · página {currentPage+1}</span><button disabled={!currentPage} onClick={()=>setTablePage(currentPage-1)}>Valores anteriores</button><button disabled={(currentPage+1)*20>=sorted.length} onClick={()=>setTablePage(currentPage+1)}>Próximos valores</button></div>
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
      role="img"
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
                  fill="#6f50c9"
                >
                  <title>
                    {t.term}: {t.frequency}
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
      <div className="result-table-scroll">
        <table>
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
      </div>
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
  dimension: string;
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
  const [dimension, setDimension] = useState(typeof initialView.dimension==='string'?initialView.dimension:'');
  const [showMissing,setShowMissing]=useState(false);
  const [network,setNetwork] = useState(initialView.network||{});
  useEffect(()=>{onViewChange?.({limit,dimension,network});},[limit,dimension,network,onViewChange]);
  const visibleValues=(dimension:string,values:any)=>Object.entries(values||{}).filter(([name])=>(showMissing||name!=="(ausente)")&&!(dimension==="layer3"&&name.toUpperCase()==="ABSTAIN"));
  const counts = Object.entries(data.counts || {}).filter(([dimension,v]) => dimension!=="author" && visibleValues(dimension,v).length>0);
  const current = counts.find(([key]) => key === dimension) || counts[0];
  const terms = [...(data.terms || [])].sort(
    (a, b) => b.frequency - a.frequency,
  );
  const filteredTerms = terms;
  return (
    <>
      <div className="visual-toolbar">
        <div>
          <h2>Explore os resultados</h2>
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
        {Object.values(data.counts||{}).some((values:any)=>Object.prototype.hasOwnProperty.call(values,"(ausente)"))&&<label><input type="checkbox" checked={showMissing} onChange={(event)=>setShowMissing(event.target.checked)}/> Incluir valores ausentes</label>}
      </div>
      <div className="result-charts">
        {data.identity_audit && <Card id="identity-audit" title="Qualidade da identificação dos perfis" caption="Diagnóstico dos identificadores armazenados"><p>{data.identity_audit.native_id_nodes} perfis com ID nativo · {data.identity_audit.fallback_nodes} dependem de identificação por nome.</p><p>{data.identity_audit.note}</p><p>{data.identity_audit.shared_labels?.length||0} nomes compartilhados por perfis distintos. Os identificadores estão preservados no JSON.</p></Card>}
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
                    dataKey="period"
                    axisLine={false}
                    tickLine={false}
                    minTickGap={32}
                    tick={{ fontSize: 11, fill: "#65738a" }}
                  />
                  <YAxis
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
                    stroke="#7255d2"
                    fill="#ede7fb"
                    strokeWidth={2.5}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <details className="chart-data-table">
              <summary>Consultar períodos e abrir textos</summary>
              <div className="result-table-scroll">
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
                        <th>{r.period}</th>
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
              </div>
            </details>
          </Card>
        )}
        {current && (
          <Card
            id="distribution"
            title={`Distribuição · ${names[current[0]] || current[0]}`}
            caption={`Até ${limit} valores · ordenação por quantidade`}
          >
            <div
              className="dimension-tabs"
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
              key={current[0]}
              onSelect={
                onExplore &&
                [
                  "platform",
                  "collection",
                  "layer1",
                  "layer2",
                ].includes(current[0])
                  ? (value) => {
                      if (value !== "(ausente)")
                        onExplore({
                          dimension: current[0],
                          value: Object.keys(current[1] as object).find((raw)=>researchLabel(raw)===value)||value,
                          label:
                            (names[current[0]] || current[0]) + ": " + value,
                        });
                    }
                  : undefined
              }
              rows={visibleValues(current[0],current[1]).map(
                ([name, value]) => ({ name:researchLabel(name), value: Number(value) }),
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
              caption={`Até 45 de ${terms.length} termos · tamanho proporcional à raiz da frequência`}
            >
              <WordCloud terms={filteredTerms} onSelect={onIgnoreTerm} />
            </Card>
            <Card
              id="term-frequency"
              title="Frequência dos termos"
              caption={`Até ${limit} de ${terms.length} termos mais frequentes`}
            >
              <Bars
                onSelect={
                  onExplore
                    ? (value) =>
                        onExplore({
                          dimension: "keyword",
                          value,
                          label: "Texto contém: " + value,
                        })
                    : undefined
                }
                rows={filteredTerms.map((t) => ({ name: t.term, value: t.frequency }))}
                limit={limit}
              />
            </Card>
          </>
        )}
        {data.topics?.length > 0 && (
          <>
          <Card
            id="topics"
            title="Distribuição dos tópicos"
            caption={`Até ${limit} de ${data.topics.length} tópicos · documentos atribuídos`}
          >
            <Bars
              onSelect={
                onExplore
                  ? (value) => {
                      const topic = data.topics.find(
                        (t: any) =>
                          (t.algorithmic_topic || `Tópico ${t.id}`) === value,
                      );
                      if (topic)
                        onExplore({
                          dimension: "topic",
                          value: String(topic.topic_id ?? topic.id),
                          label: value,
                        });
                    }
                  : undefined
              }
              rows={data.topics.map((t: any) => ({
                name: t.algorithmic_topic || `Tópico ${t.id}`,
                value: t.count,
              }))}
              limit={limit}
            />
          </Card>
          {data.topic_diagnostics && (
            <Card
              id="topic-diagnostics"
              title="Diagnóstico dos tópicos"
              caption="Validação de sobreposição e qualidade temática"
            >
              <div className="topic-diagnostics">
                <div className="diagnostic-row">
                  <strong>Tópicos regulares:</strong>
                  <span>{data.topic_diagnostics.regular_topics}</span>
                </div>
                <div className="diagnostic-row">
                  <strong>Documentos em outliers:</strong>
                  <span>
                    {data.topic_diagnostics.outlier_documents} (
                    {(data.topic_diagnostics.outlier_fraction * 100).toFixed(
                      1
                    )}%
                  )
                  </span>
                </div>
                <div className="diagnostic-row">
                  <strong>Tópicos pequenos (&lt;5 docs):</strong>
                  <span>
                    {data.topic_diagnostics.small_topics.join(", ") || "Nenhum"}
                  </span>
                </div>
                {data.topic_diagnostics.overlap_candidates.length > 0 && (
                  <>
                    <div className="diagnostic-row warning">
                      <strong>⚠️ Tópicos com sobreposição (Jaccard ≥ 0,25):</strong>
                      <span>
                        Considere reduzir o número de tópicos ou mesclar os
                        sobrepostos.
                      </span>
                    </div>
                    {data.topic_diagnostics.overlap_candidates.map(
                      (oc: any, i: number) => (
                        <div key={i} className="overlap-pair">
                          <strong>Tópico {oc.left}</strong> ×{" "}
                          <strong>Tópico {oc.right}</strong>
                          <span> Jaccard {oc.jaccard}</span>
                          <span className="shared-terms">
                            Compartilham: {oc.shared_terms.join(", ")}
                          </span>
                        </div>
                      )
                    )}
                  </>
                )}
                {!data.topic_diagnostics.overlap_candidates.length && (
                  <div className="diagnostic-row ok">
                    <strong>✓ Nenhuma sobreposição significativa detectada</strong>
                    <span>Os tópicos são bem distintos.</span>
                  </div>
                )}
              </div>
            </Card>
          )}
          </>
        )}
        {data.analysis_type === 'concordance' && (
          <>
          <Card
            id="concordance"
            title={`Concordância · “${data.target_term}”`}
            caption={`${data.total_matches} ocorrências · janela de ±${data.window} palavras`}
          >
            <div className="concordance-examples">
              {data.examples.map((ex: any, i: number) => (
                <div key={i} className="concordance-row">
                  <span className="concordance-left">{ex.left}</span>
                  <strong className="concordance-term">{ex.term}</strong>
                  <span className="concordance-right">{ex.right}</span>
                  <span className="concordance-meta">
                    {ex.platform} · {ex.created_at ? new Date(ex.created_at).toLocaleDateString("pt-BR") : "—"}
                  </span>
                </div>
              ))}
              {!data.examples.length && <p>Nenhuma ocorrência encontrada no recorte.</p>}
            </div>
            {data.collocates?.length > 0 && (
              <div className="collocates">
                <h4>Colocações (palavras próximas ao termo-alvo)</h4>
                <Bars
                  rows={data.collocates.map((c: any) => ({ name: c.term, value: c.frequency }))}
                  limit={limit}
                />
              </div>
            )}
          </Card>
          </>
        )}
        {data.analysis_type === 'dictionary' && (
          <>
          <Card
            id="dictionary"
            title={`Dicionário · "${data.dictionary_name}"`}
            caption={`Agrupado por ${data.dimension} · ${data.results.length} termo(s)`}
          >
            <div className="dictionary-results">
              {data.results.map((r: any) => (
                <div key={r.term} className="dictionary-term">
                  <strong>{r.term}</strong>
                  <span>Total: {r.total_count}</span>
                  <div className="dictionary-breakdown">
                    {r.by_dimension.map((d: any) => (
                      <span key={d.dimension_value}>
                        {d.dimension_value}: {d.count}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="dictionary-summary">
              <h4>Resumo por dimensão</h4>
              <Bars
                rows={data.dimension_summary.map((d: any) => ({ name: d.dimension_value, value: d.total_terms_found }))}
                limit={limit}
              />
            </div>
          </Card>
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
            caption={`Até ${limit} de ${data.positions.length} unidades · sem interpretação automática dos extremos`}
          >
            <Bars
              rows={data.positions.map((p: any) => ({
                name: p.label || p.unit,
                value: p.position,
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
            <NetworkChart data={data} initialView={network} onViewChange={setNetwork} onIgnoreTerm={onIgnoreTerm}/>
          </Card>
        )}
        {data.coverage && (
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
            <ResultTable
              rows={data.contingency.map((row:any)=>({...row,row:researchLabel(row.row),column:researchLabel(row.column)}))}
              columns={[
                ["row", names[data.cross_dimensions?.[0]] || "Dimensão 1"],
                ["column", names[data.cross_dimensions?.[1]] || "Dimensão 2"],
                ["count", "Documentos"],
              ]}
            />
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
      {!!data.notes?.length && (
        <details className="method-notes">
          <summary>Notas de interpretação e limites</summary>
          {data.notes.map((note: string, i: number) => (
            <p key={i}>{note}</p>
          ))}
        </details>
      )}
    </>
  );
}
