"use client";
import {completeTable,formHint} from "./panel-tools";
import { ScrollableRegion } from "./scrollable-region";
import { useRef, useId, useMemo, useState, useEffect } from "react";

function layout(nodes: any[], edges: any[]) {
  const points = nodes.map((n, i) => ({
    id: String(n.id),
    x: 390 + 230 * Math.cos(i * 2.399963),
    y: 270 + 180 * Math.sin(i * 2.399963),
  }));
  const map = new Map(points.map((p) => [p.id, p]));
  for (let step = 0; step < 180; step++) {
    const force = new Map(
      points.map((p) => [
        p.id,
        { x: (390 - p.x) * 0.012, y: (270 - p.y) * 0.012 },
      ]),
    );
    for (let i = 0; i < points.length; i++)
      for (let j = i + 1; j < points.length; j++) {
        const a = points[i],
          b = points[j];
        let dx = a.x - b.x,
          dy = a.y - b.y;
        const dist = Math.max(6, Math.hypot(dx, dy));
        const power = 1900 / (dist * dist);
        dx = (dx / dist) * power;
        dy = (dy / dist) * power;
        force.get(a.id)!.x += dx;
        force.get(a.id)!.y += dy;
        force.get(b.id)!.x -= dx;
        force.get(b.id)!.y -= dy;
      }
    for (const e of edges) {
      const a = map.get(String(e.source)),
        b = map.get(String(e.target));
      if (!a || !b || a === b) continue;
      const dx = b.x - a.x,
        dy = b.y - a.y,
        dist = Math.max(1, Math.hypot(dx, dy));
      const pull = (dist - 90) * 0.018;
      force.get(a.id)!.x += (dx / dist) * pull;
      force.get(a.id)!.y += (dy / dist) * pull;
      force.get(b.id)!.x -= (dx / dist) * pull;
      force.get(b.id)!.y -= (dy / dist) * pull;
    }
    const cooling = 1 - step / 220;
    for (const p of points) {
      const f = force.get(p.id)!;
      p.x = Math.max(
        85,
        Math.min(695, p.x + Math.max(-12, Math.min(12, f.x)) * cooling),
      );
      p.y = Math.max(
        45,
        Math.min(485, p.y + Math.max(-12, Math.min(12, f.y)) * cooling),
      );
    }
  }
  if (points.length > 1) {
    const minX = Math.min(...points.map((p) => p.x)),
      maxX = Math.max(...points.map((p) => p.x)),
      minY = Math.min(...points.map((p) => p.y)),
      maxY = Math.max(...points.map((p) => p.y));
    const scale = Math.min(
      580 / Math.max(1, maxX - minX),
      390 / Math.max(1, maxY - minY),
    );
    for (const p of points) {
      p.x = 390 + (p.x - (minX + maxX) / 2) * (630/Math.max(1,maxX-minX));
      p.y = 270 + (p.y - (minY + maxY) / 2) * scale;
    }
  }
  return map;
}

export default function NetworkChart({ data,initialView={},onViewChange,onIgnoreTerm,onPair }: { data: any;onPair?:(a:string,b:string)=>void;initialView?:any;onViewChange?:(v:any)=>void;onIgnoreTerm?:(term:string)=>void }) {
  const [zoom,setZoom]=useState(1),[pan,setPan]=useState([0,0]);
  const drag=useRef<number[]|null>(null);
  const [sort,setSort]=useState({key:"weight",dir:-1});
  const other=(e:any)=>String(e.source)===focus?String(e.target):String(e.source);
  function heading(key:string,text:string){
    return <button onClick={()=>{setRelationPage(0);setSort({key,dir:sort.key===key?-sort.dir:key==="word"?1:-1})}}>{text} {sort.key===key?(sort.dir===1?"↑":"↓"):"↕"}</button>;
  }
  const [limit, setLimit] = useState([20,30,50,80,100].includes(initialView.limit)?initialView.limit:30);
  const [minimum, setMinimum] = useState(Number.isFinite(initialView.minimum)?Math.max(1,initialView.minimum):1);
  const [association,setAssociation]=useState<'frequency'|'pmi'>('frequency');
  const [focus, setFocus] = useState(typeof initialView.focus==='string'?initialView.focus:'');
  const [platform,setPlatform]=useState(initialView.platform || '');
  const [interaction,setInteraction]=useState(initialView.interaction || '');
  const [neighbors,setNeighbors]=useState(!!initialView.neighbors);
  useEffect(()=>{onViewChange?.({limit,minimum,focus,platform,interaction,neighbors});},[limit,minimum,focus,platform,interaction,neighbors,onViewChange]);
  const platforms = [...new Set<string>((data.nodes || []).map((n:any)=>n.platform).filter(Boolean))];
  const interactionTypes = [...new Set<string>((data.edges || []).flatMap((e:any)=>Object.keys(e.types || {})))];
  const eligibleEdges = useMemo(()=>(!data.directed&&data.display_edges?data.display_edges:data.edges || []).map((e:any)=>interaction?{...e,weight:e.types?.[interaction] || 0}:e).filter((e:any)=>e.weight>0),[data,interaction]);
  const neighborhood = new Set<string>([focus]);
  if(neighbors && focus) for(const e of eligibleEdges) if(String(e.source)===focus || String(e.target)===focus){neighborhood.add(String(e.source));neighborhood.add(String(e.target));}

  const [search, setSearch] = useState("");
  const [relationPage, setRelationPage] = useState(0);
  const marker = useId().replaceAll(":", "");
  const ranked = useMemo(
    () =>
      [...(data.nodes || [])].filter(n=>(!platform || n.platform===platform) && (!neighbors || !focus || neighborhood.has(String(n.id)))).sort(
        (a, b) =>
          (b.weighted_degree ?? b.frequency ?? b.weight ?? 0) -
            (a.weighted_degree ?? a.frequency ?? a.weight ?? 0) ||
          String(a.id).localeCompare(String(b.id)),
      ),
    [data, platform, neighbors, focus, eligibleEdges],
  );
  const nodes = useMemo(() => {
    const shown = ranked.slice(0, limit);
    const target = ranked.find((n) => String(n.id) === focus);
    if (target && !shown.some((n) => n.id === target.id))
      return [...shown.slice(0, limit - 1), target];
    return shown;
  }, [ranked, limit, focus]);
  const ids = new Set(nodes.map((n) => String(n.id)));
  const edges = useMemo(
    () =>
      [...eligibleEdges]
        .filter(
          (e) =>
            e.weight >= minimum &&
            ids.has(String(e.source)) &&
            ids.has(String(e.target)),
        )
        .sort((a, b) => (association==='pmi'?(b.pmi??-Infinity)-(a.pmi??-Infinity):b.weight-a.weight))
        .slice(0, 250),
    [eligibleEdges, nodes, minimum, association],
  );
  const positions = useMemo(() => layout(nodes, edges), [nodes, edges]);
  const connected = new Set<string>([focus]);
  for (const e of edges)
    if (String(e.source) === focus || String(e.target) === focus) {
      connected.add(String(e.source));
      connected.add(String(e.target));
    }
  const active = nodes.find((n) => String(n.id) === focus);
  const labels = new Map(
    ranked.map((n) => [String(n.id), String(n.label || n.id)]),
  );
  const matches = search.trim()
    ? ranked
        .filter((n) =>
          String(n.label || n.id)
            .toLocaleLowerCase()
            .includes(search.trim().toLocaleLowerCase()),
        )
        .slice(0, 30)
    : [];
  useEffect(()=>setRelationPage(0),[focus,minimum,association]);
  const relations = [...eligibleEdges]
    .filter(e=>(data.directed||e.weight>=minimum)&&(String(e.source)===focus||String(e.target)===focus))
    .sort((a,b)=>sort.dir*(sort.key==="word"?other(a).localeCompare(other(b),"pt-BR"):(a[sort.key]??-Infinity)-(b[sort.key]??-Infinity)));
  const caption = !data.directed?"Mostrando "+nodes.length+" das "+data.nodes.length.toLocaleString("pt-BR")+" palavras e "+edges.length+" das "+(data.edges?.length||0).toLocaleString("pt-BR")+" ligações.":`Plataforma: ${platform || "todas"} · Tipo: ${interaction || "todos"} · Vizinhança: ${neighbors && focus ? "sim" : "não"} · ${nodes.length} de ${data.nodes?.length || 0} nós · ${edges.length} de ${data.edges?.length || 0} arestas · peso mínimo ${minimum}${focus ? " · destaque: " + labels.get(focus) : ""}`;
  return (
    <>
      <div className="network-search">
        <label>
          Buscar termo na rede completa
          <input
            value={search}
            placeholder="Digite parte do nome"
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        {search.trim() && (
          <div className="network-search-results">
            <p>
              {matches.length
                ? "Selecione um resultado (até 30 correspondências)."
                : "Nenhum termo encontrado."}
            </p>
            {matches.map((n) => (
              <button
                key={n.id}
                onClick={() => {
                  setFocus(String(n.id));
                  setSearch("");
                  setRelationPage(0);
                }}
              >
                {n.label || n.id} <small>{n.platform || "Termo"}</small>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="graph-controls">
        {!!platforms.length && <label>Plataforma da rede<select aria-label="Plataforma da rede" value={platform} onChange={e=>{setPlatform(e.target.value);setFocus('');setRelationPage(0);}}><option value="">Todas</option>{platforms.map(p=><option key={p}>{p}</option>)}</select></label>}
        {!!interactionTypes.length && <label>Tipo de interação<select aria-label="Tipo de interação" value={interaction} onChange={e=>{setInteraction(e.target.value);setRelationPage(0);}}><option value="">Todos</option>{interactionTypes.map(t=><option key={t}>{t}</option>)}</select></label>}
        <label className="network-neighborhood"><input type="checkbox" checked={neighbors} onChange={e=>setNeighbors(e.target.checked)}/>Somente vizinhos (palavras ligadas diretamente ao termo selecionado)</label>
        <label>
          Nós exibidos
          <select
            value={limit}
            onChange={(e) => {
              setLimit(Number(e.target.value));
              setFocus("");
            }}
          >
            {[20, 30, 50, 80].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label>
          Peso mínimo
          <input
            type="number"
            min={1}
            value={minimum}
            onChange={(e) =>
              setMinimum(Math.max(1, Number(e.target.value) || 1))
            }
          />
        </label>
        {!data.directed&&data.display_edges&&<label>Ordenar associações<select value={association} onChange={(e)=>{setAssociation(e.target.value as 'frequency'|'pmi');setSort({key:e.target.value==="frequency"?"weight":"pmi",dir:-1})}}><option value="frequency">Frequência</option><option value="pmi">PMI</option></select></label>}
        <label>
          Destacar termo
          <select
            value={focus}
            onChange={(e) => {
              setFocus(e.target.value);
              setRelationPage(0);
            }}
          >
            <option value="">Todos os exibidos</option>
            {nodes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.label || n.id}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="network-legend">
        ● Tamanho: {data.directed ? "grau ponderado" : "frequência"} · Linha:{" "}
        {data.directed ? "interação" : "coocorrência"} · Espessura: peso{" "}
        {data.directed
          ? "· Seta: autor → autor do registro-pai"
          : "· Todos os nós têm a mesma cor; não há comunidades calculadas"}
        . Seleção inclui o nó buscado no limite visual.
      </p>
      <div className="inline">
        <button className="text-button" onClick={()=>setZoom(Math.min(5,zoom+.5))}>Ampliar rede</button>
        <button className="text-button" onClick={()=>setZoom(Math.max(1,zoom-.5))}>Reduzir rede</button>
        <button className="text-button" onClick={()=>{setZoom(1);setPan([0,0])}}>Centralizar</button>
        <small>{zoom*100}% · Arraste o fundo para mover a rede.</small>
      </div>
      <svg
        ref={(el) => {
          if (el) {
            const card = el.closest<HTMLElement>("[data-chart-id]");
            if (card) card.dataset.chartCaption = caption;
          }
        }}
        data-export-svg
        viewBox={[390-390/zoom+pan[0],270-270/zoom+pan[1],780/zoom,540/zoom].join(" ")}
        style={{maxHeight:"none",touchAction:"none",cursor:"grab"}}
        onPointerDown={e=>{
          if((e.target as Element).closest('[role="button"]'))return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current=[e.clientX,e.clientY,...pan];
        }}
        onPointerMove={e=>{
          if(!drag.current)return;
          const [x,y,px,py]=drag.current;
          const scale=780/e.currentTarget.clientWidth/zoom;
          setPan([px+(x-e.clientX)*scale,py+(y-e.clientY)*scale]);
        }}
        onLostPointerCapture={()=>{drag.current=null}}
        role="group"
        aria-label={
          data.directed
            ? "Rede de interações entre autores"
            : "Rede de coocorrência entre palavras"
        }
        className="network-svg"
      >
        <defs>
          <marker
            id={marker}
            markerWidth="6"
            markerHeight="6"
            refX="14"
            refY="3"
            orient="auto"
          >
            <path d="M0 0L6 3L0 6" fill="#8a96b2" />
          </marker>
        </defs>
        {edges.map((e, i) => {
          const a = positions.get(String(e.source))!,
            b = positions.get(String(e.target))!;
          const selected =
            !focus || String(e.source) === focus || String(e.target) === focus;
          return (
            <path
              key={i}
              d={
                a === b
                  ? `M${a.x} ${a.y}c-45 -55 45 -55 0 0`
                  : `M${a.x} ${a.y}L${b.x} ${b.y}`
              }
              fill="none"
              stroke={focus && selected ? "#16695f" : "#9aa7c0"}
              strokeOpacity={selected ? 0.65 : 0.07}
              strokeWidth={Math.min(5, 1 + Math.log1p(e.weight))}
              markerEnd={data.directed ? `url(#${marker})` : undefined}
            >
              <title>
                {labels.get(String(e.source))} → {labels.get(String(e.target))}:{" "}
                {e.weight}{typeof e.pmi==='number'?` · PMI ${e.pmi}`:''}
              </title>
            </path>
          );
        })}
        {nodes.map((n, i) => {
          const p = positions.get(String(n.id))!;
          const selected = !focus || connected.has(String(n.id));
          const size = Math.min(
            18,
            6 + Math.log1p(n.weighted_degree ?? n.frequency ?? n.weight ?? 1) * 1.5,
          );
          const label = String(n.label || n.id);
          return (
            <g
              key={n.id}
              opacity={selected ? 1 : 0.16}
              role="button"
              tabIndex={0}
              aria-label={`Destacar ${label}`}
              aria-pressed={focus === String(n.id)}
              onClick={() => {
                setFocus(focus === String(n.id) ? "" : String(n.id));
                setRelationPage(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setFocus(focus === String(n.id) ? "" : String(n.id));
                  setRelationPage(0);
                }
              }}
            >
              <circle
                className="network-node-halo"
                cx={p.x}
                cy={p.y}
                r={size + 4}
                fill={focus === String(n.id) ? "#cce4db" : "#ecf3ef"}
              />
              <circle
                cx={p.x}
                cy={p.y}
                r={size}
                fill={
                  "#22675f"
                }
                stroke="#fff"
                strokeWidth="2"
              >
                <title>{formHint(data.terms?.find((t:any)=>t.term===label)?.forms)||label}</title>
              </circle>
              {(i < 6 || connected.has(String(n.id))) && (
                <text
                  x={p.x}
                  y={p.y - size - 10}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="500"
                  fill="#29354d"
                  stroke="#fff"
                  strokeWidth="4"
                  paintOrder="stroke"
                >
                  {label.length > 23 && !connected.has(String(n.id)) ? label.slice(0, 21) + "…" : label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="graph-inspector">
        {active ? (
          <>
            <strong>{active.label || active.id}</strong>
            <span>
              {data.directed&&<>{active.platform} · ID: {active.id} · {active.identity_basis} · </>}
              {data.directed
                ? `Entrada ${active.in_degree} · Saída ${active.out_degree} · Grau ponderado ${active.weighted_degree}`
                : `Ocorrências ${active.frequency ?? active.weight ?? "—"}`}
            </span>
            <button className="text-button" onClick={() => setFocus("")}>
              Limpar destaque
            </button>
            {!data.directed&&onIgnoreTerm&&<button className="text-button" onClick={()=>onIgnoreTerm(String(active.id))}>Ignorar este termo</button>}
          </>
        ) : (
          <span>
            Clique em um nó para destacar suas relações. Posições estáticas;
            proximidade visual não representa uma medida científica.
          </span>
        )}
      </div>
      {active && (
        <section className="node-relations">
          <h4>Relações de {active.label || active.id}</h4>
          <p>
            {relations.length} vínculos do tipo selecionado, inclusive fora da
            figura. {!data.directed && "O peso mínimo da rede também vale para a tabela."} {!data.directed && 'Peso conta coocorrências. PMI compara a associação observada com a esperada se os termos fossem independentes.'}
          </p>
          <ScrollableRegion className="result-table-scroll" label="Relações do nó">
            <table ref={completeTable(()=>relations.map(e=>({Origem:labels.get(String(e.source))||e.source,Destino:labels.get(String(e.target))||e.target,Peso:e.weight,PMI:e.pmi}))) }>
              <thead>
                <tr>
                  {data.directed?<><th>Origem</th><th>Destino</th></>:<th>{heading("word","Palavra associada")}</th>}
                  <th>{heading("weight","Peso")}</th>
                  {!data.directed&&data.display_edges&&<th>{heading("pmi","PMI")}</th>}
                  {!data.directed&&<th>Leitura</th>}
                </tr>
              </thead>
              <tbody>
                {relations
                  .slice(relationPage * 10, relationPage * 10 + 10)
                  .map((e, i) => (
                    <tr key={i}>
                      {data.directed?<><td>{labels.get(String(e.source)) || e.source}</td><td>{labels.get(String(e.target)) || e.target}</td></>:<td>{other(e)}</td>}
                      <td>{e.weight}</td>
                      {!data.directed&&data.display_edges&&<td>{typeof e.pmi==='number'?e.pmi.toLocaleString("pt-BR",{minimumFractionDigits:1,maximumFractionDigits:2}):'—'}</td>}
                      {!data.directed&&<td><button className="text-button" onClick={()=>onPair?.(focus,other(e))}>Ver textos com estas duas palavras</button></td>}
                    </tr>
                  ))}
              </tbody>
            </table>
          </ScrollableRegion>
          {!relations.length && <p>Nenhum vínculo armazenado para este nó.</p>}
          <div className="table-pager">
            <button
              disabled={!relationPage}
              onClick={() => setRelationPage(relationPage - 1)}
            >
              Relações anteriores
            </button>
            <span>
              {relationPage + 1} /{" "}
              {Math.max(1, Math.ceil(relations.length / 10))}
            </span>
            <button
              disabled={(relationPage + 1) * 10 >= relations.length}
              onClick={() => setRelationPage(relationPage + 1)}
            >
              Próximas relações
            </button>
          </div>
        </section>
      )}
      <div className="network-notes">
        <p role="status">{caption}.</p>
        <p>Rótulos dos seis nós prioritários e do selecionado. Passe o mouse ou selecione outro nó para consultar seu nome.</p>
        <p>CSV e JSON incluem todos os nós e vínculos da análise.</p>
      </div>
    </>
  );
}
