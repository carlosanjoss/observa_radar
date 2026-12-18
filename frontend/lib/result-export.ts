import {scalingQuality} from './result-quality';
export const methodNames: Record<string, string> = {
  dictionary:"Dicionários temáticos", concordance:"Concordância e colocações", contrast:"Comparação de recortes",
  descriptive: "Análise descritiva",
  lexical: "Exploração lexical",
  lda: "Tópicos · LDA",
  bertopic: "Tópicos · BERTopic",
  wordscores: "Wordscores",
  wordfish: "Wordfish",
  network: "Rede de interação social",
  sentiment: "Sentimento",
  ner: "Entidades",
};
export const dimensionNames: Record<string, string> = {
  platform: "Plataforma",
  layer1: "Classificação binária",
  layer2: "Tipos de preconceito",
  layer3: "Hostilidade",
  layer4: "Dimensões discursivas",
  collection: "Coleta", day:"Dia", platform_layer2:"Plataforma × tipo de preconceito",
  author: "Autor",
};
export const formatNumber = (value: number) =>
  new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 }).format(value);
export type ExportTable = {
  id: string;
  title: string;
  rows: Record<string, any>[];
};

export function resultTables(data: any): ExportTable[] {
  const tables: ExportTable[] = [];
  const quality=scalingQuality(data);
  if(quality)tables.push({id:'integrity',title:'Integridade das posições',rows:[{status:quality.status,total:quality.total_positions,finitas:quality.finite_positions,problemas:quality.issues.join(' ')}]});
  for (const [key, counts] of Object.entries(data.counts || {}))
    tables.push({
      id: "count-" + key,
      title: dimensionNames[key] || key,
      rows: Object.entries(counts as object).map(([value, count]) => ({
        valor: value,
        documentos: count,
      })),
    });
  const arrays: Record<string, string> = {
    time_breakdown:"Série temporal por dimensão", collocates:"Colocações", examples:"Amostra de concordâncias",
    time_series: "Série temporal",
    contingency: "Cruzamentos",
    terms: "Frequências de palavras",
    topics: "Tópicos",
    positions: "Posições estimadas",
    nodes: "Nós da rede",
    edges: "Arestas da rede",
    assignments: "Atribuições de documentos",
    entities: "Entidades",
  };
  for (const [id, title] of Object.entries(arrays))
    if (Array.isArray(data[id]) && data[id].length && typeof data[id][0] === "object")
      tables.push({ id, title, rows: data[id] });
  for(const dict of data.dictionaries || (data.analysis_type==='dictionary'?[data]:[])){
    tables.push({id:'dictionary-'+tables.length,title:dict.dictionary_name || dict.name || 'Dicionário', rows:(dict.results||[]).flatMap((t:any)=>t.by_dimension.map((v:any)=>({termo:t.term,...v})))});
  }
  if(data.analysis_type==='contrast') tables.push({id:'contrast',title:'Comparação de recortes',rows:data.results||[]});
  for(const [dimension,rows] of Object.entries(data.topic_crossings||{})) tables.push({id:'topics-'+dimension,title:'Tópicos por '+(dimensionNames[dimension]||dimension),rows:(rows as any[]).map(r=>({...r,topico:data.topics?.find((t:any)=>String(t.id??t.topic_id)===String(r.topic_id))?.algorithmic_topic}))});
  if(data.dictionaries?.length)tables.push({id:"prevalence",title:"Textos por dicionário e grupo",rows:data.dictionaries.flatMap((d:any)=>(d.dimension_summary||[]).map((r:any)=>({dicionario:d.dictionary_name,...r})))});
  return tables;
}
const scalar = (value: any) =>
  value == null
    ? ""
    : typeof value === "object"
      ? JSON.stringify(value)
      : String(value);
// Escape spreadsheet formula prefixes even after whitespace/control characters.
export function tableCsv(table: ExportTable) {
  const keys = [...new Set(table.rows.flatMap(Object.keys))];
  const cell = (value: any) => {
    let s = scalar(value);
    if (/^[\s\u0000-\u001f]*[=+@-]/.test(s) && typeof value !== "number")
      s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  return (
    "\uFEFF" +
    [
      keys.map(cell).join(","),
      ...table.rows.map((r) => keys.map((k) => cell(r[k])).join(",")),
    ].join("\r\n")
  );
}
const md = (value: any) =>
  scalar(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replace(/[\\`*_{}\[\]()#+!|]/g, "\\$&")
    .replace(/\r?\n/g, "<br>");
export function markdownReport(run: any, data: any, annotations: any[] = []) {
  const quality=scalingQuality(data);
  const lines = [
    `# ${md(run.name || "Análise Radar")}`,
    "",
    `- Método: ${md(methodNames[run.analysis_type] || run.analysis_type)}`,
    `- Identificador: ${md(run.id)}`,
    `- Criada em: ${md(run.created_at)}`,
    `- Documentos: ${md(run.document_count)}`,
    `- Status: ${md(run.status)}`,
    "",
    "## Recorte e parâmetros",
    "",
  ];
  if(quality?.status==='invalid')lines.splice(2,0,'> **RESULTADO NUMÉRICO INVÁLIDO — não interpretar as posições.**',...quality.issues.map((s:string)=>'> '+md(s)),'');
  for (const [name, value] of [
    ["Filtros", run.filters],
    ["Parâmetros", run.parameters],
    ["Proveniência", data.provenance],
  ]) {
    lines.push(`### ${name}`, "");
    for (const [key, v] of Object.entries(value || {}))
      lines.push(`- **${md(key)}:** ${md(v)}`);
    lines.push("");
  }
  lines.push("## Resultados", "");
  for (const t of resultTables(data)) {
    const keys = [...new Set(t.rows.flatMap(Object.keys))];
    lines.push(
      `### ${md(t.title)}`,
      "",
      `| ${keys.map(md).join(" | ")} |`,
      `| ${keys.map(() => "---").join(" | ")} |`,
      ...t.rows
        .slice(0, 200)
        .map((r) => `| ${keys.map((k) => md(r[k])).join(" | ")} |`),
      "",
    );
    if (t.rows.length > 200)
      lines.push(
        `Exibidas 200 de ${t.rows.length} linhas. Exporte CSV ou JSON para os dados completos.`,
        "",
      );
  }
  if (data.coverage) {
    lines.push("## Cobertura", "");
    for (const [k, v] of Object.entries(data.coverage))
      lines.push(`- **${md(k)}:** ${md(v)}`);
    lines.push("");
  }
  lines.push("## Interpretações humanas", "");
  if (!run.validations?.length)
    lines.push("Nenhuma interpretação registrada.", "");
  for (const v of run.validations || [])
    lines.push(
      `### Tópico ${md(v.topic_id)} — ${md(v.human_label)}`,
      "",
      md(v.human_interpretation),
      "",
      `Autor: ${md(v.user_id)} · Data: ${md(v.created_at)}`,
      "",
    );
  lines.push('## Anotações pessoais', '', ...annotations.flatMap(n => [`### ${md(n.chart_id)}`, '', md(n.text), '', `Etiquetas: ${md((n.tags || []).join(', '))} · Atualizada: ${md(n.updated_at || n.created_at)}`, '']));
  lines.push(
    "## Notas metodológicas",
    "",
    ...(data.notes || []).map((n: string) => `- ${md(n)}`),
    "",
    "Resultados computacionais exigem interpretação do pesquisador. Gráficos podem exibir subconjuntos sinalizados; JSON preserva o resultado armazenado.",
    "",
  );
  return lines.join("\n");
}
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const NS = "http://www.w3.org/2000/svg";
export function chartSvg(
  source: SVGSVGElement,
  title: string,
  subtitle: string,
) {
  const clone = source.cloneNode(true) as SVGSVGElement;
  const originals = [source, ...Array.from(source.querySelectorAll("*"))];
  const copies = [clone, ...Array.from(clone.querySelectorAll("*"))];
  // Freeze computed presentation styles so the file is portable outside the app.
  const properties = [
    "fill",
    "fill-opacity",
    "stroke",
    "stroke-width",
    "stroke-opacity",
    "stroke-dasharray",
    "opacity",
    "font-family",
    "font-size",
    "font-weight",
    "text-anchor",
    "dominant-baseline",
    "paint-order",
    "visibility",
  ];
  originals.forEach((el, i) => {
    const styles = getComputedStyle(el);
    properties.forEach((p) =>
      (copies[i] as SVGElement).style.setProperty(
        p,
        styles.getPropertyValue(p),
      ),
    );
  });
  const rect = source.getBoundingClientRect();
  const view = source.viewBox.baseVal;
  const width = view.width || rect.width || 800,
    height = view.height || rect.height || 400;
  const out = document.createElementNS(NS, "svg");
  out.setAttribute("xmlns", NS);
  out.setAttribute("width", String(width));
  out.setAttribute("height", String(height + 126));
  out.setAttribute("viewBox", `0 0 ${width} ${height + 126}`);
  const bg = document.createElementNS(NS, "rect");
  bg.setAttribute("width", "100%");
  bg.setAttribute("height", "100%");
  bg.setAttribute("fill", "#ffffff");
  out.append(bg);
  const label = (text: string, y: number, size: number, color: string) => {
    const node = document.createElementNS(NS, "text");
    node.setAttribute("x", "20");
    node.setAttribute("y", String(y));
    node.setAttribute("font-family", "Arial, sans-serif");
    node.setAttribute("font-size", String(size));
    node.setAttribute("fill", color);
    const ctx = document.createElement("canvas").getContext("2d");
    if (ctx) {
      ctx.font = `${size}px Arial`;
      if (ctx.measureText(text).width > width - 40) {
        node.setAttribute("textLength", String(width - 40));
        node.setAttribute("lengthAdjust", "spacingAndGlyphs");
      }
    }
    node.textContent = text;
    out.append(node);
  };
  label(title, 30, 18, "#202944");
  label(subtitle, 53, 11, "#52617a");
  clone.setAttribute("x", "0");
  clone.setAttribute("y", "68");
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  clone.style.width = "";
  clone.style.height = "";
  clone.style.maxHeight = "";
  out.append(clone);
  label("Radar · Visualização do recorte exibido", height + 102, 11, "#52617a");
  return new Blob([new XMLSerializer().serializeToString(out)], {
    type: "image/svg+xml;charset=utf-8",
  });
}
export async function pngFromSvg(svg: Blob) {
  const url = URL.createObjectURL(svg);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () =>
        reject(new Error("Não foi possível renderizar a imagem. Tente SVG."));
      img.src = url;
    });
    const scale = Math.min(2, 8192 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(img.width * scale);
    canvas.height = Math.ceil(img.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx)
      throw new Error("Exportação de imagem indisponível neste navegador.");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Falha ao gerar PNG."))),
        "image/png",
      ),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
