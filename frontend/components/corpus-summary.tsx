"use client";
import { dimensionNames, formatNumber } from "@/lib/result-export";
import { researchLabel } from "@/lib/research-labels";
export const fieldLabel = (key: string) =>
  dimensionNames[key] ||
  (
    {
      dictionary_name:"Nome do dicionário", dictionaries:"Dicionários", terms:"Termos pesquisados",
      dimension:"Agrupamento", contrast_filters:"Filtros do recorte B", label_a:"Nome do recorte A", label_b:"Nome do recorte B",
      layer2_exclusive:"Apenas as categorias selecionadas", include_variants:"Incluir variações de plural",
      ignore_accents:"Ignorar acentos", normalization:"Agrupamento das formas", word_form:"Agrupamento das formas",
      max_features:"Tamanho máximo do vocabulário", max_iter:"Máximo de iterações", top_n:"Quantidade de itens em destaque",
      max_collocates:"Máximo de palavras vizinhas", long_text_strategy:"Tratamento de textos longos",
      reference_lengths:"Comprimento das referências", position:"Posição", field:"Campo",
      start_date: "Data inicial",
      end_date: "Data final",
      keyword: "Palavra-chave",
      period: "Agrupamento temporal",
      n_topics: "Número de tópicos",
      min_topic_size: "Tamanho mínimo do tópico",
      min_frequency: "Frequência mínima",
      max_terms: "Máximo de termos",
      target_term:"Termo-alvo",target_terms:"Termos-alvo",max_examples:"Exemplos na apresentação inicial",reference_labels:"Rótulos de referência",unit_identity:"Identificação da unidade",reference_groups:"Grupos de referência",cross_dimensions:"Dimensões do cruzamento",window: "Janela de contexto",
      seed: "Semente",
      unit: "Unidade",
      stopwords: "Palavras ignoradas",
      references: "Referências",
      direction: "Orientação",
      wordfish_vocabulary_limit: "Limite de termos do Wordfish",
      wordfish_solver: "Ajuste do Wordfish",
      exclude_conflicting_references: "Retirar referências conflitantes da calibração",
      embedding_model: "Modelo de embeddings",
      embedding_revision: "Revisão do modelo",
    } as Record<string, string>
  )[key] ||
  key.replaceAll("_", " ");
export function readable(value: any): string {
  return Array.isArray(value)
    ? value.map(readable).join(", ")
    : value === null || value === undefined
      ? "—"
      : typeof value === "boolean"
        ? value
          ? "Sim"
          : "Não"
        : typeof value === "object"
          ? Object.entries(value)
              .map(([k, v]) => `${k}: ${readable(v)}`)
              .join("; ")
          : /^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? String(value).split("-").reverse().join("/") : researchLabel(value);
}
const optionNames: Record<string,string> = {
  none:"Não agrupar",lemma:"Lematização",stem:"Radical",chunk_mean:"Combinar os trechos de cada texto",
  truncate:"Usar o início do texto",platform_author:"Plataforma e autor",document:"Documento",author:"Autor",
  day:"Dia",month:"Mês",year:"Ano",
};
const verbatim = new Set(["keyword","terms","target_term","target_terms","embedding_model","embedding_revision","name","dictionary_name","label_a","label_b"]);
export function parameterValue(key:string,value:any):string {
  if(key==="layer1") return (Array.isArray(value)?value:[value]).map(researchLabel).join(", ") || "Todos";
  if(key==="cross_dimensions") return (Array.isArray(value)?value:[]).map(fieldLabel).join(" × ") || "Sem cruzamento";
  if(key==="dimension") return value ? fieldLabel(value) : "Todo o recorte";
  if(key==="direction") return Array.isArray(value) && value.filter(Boolean).length===2
    ? "Lado negativo: ID "+value[0]+". Lado positivo: ID "+value[1]+"." : "Orientação automática";
  if(key==="references") return Object.entries(value||{}).map(([id,v])=>"ID "+id+" na posição "+readable(v)).join("; ") || "Sem textos individuais";
  if(key==="reference_groups") return (Array.isArray(value)?value:[]).map((g:any,i:number)=>{
    const filters=Object.entries(g).filter(([k,v])=>!["id","position"].includes(k) && v!==null && v!=="").map(([k,v])=>fieldLabel(k)+": "+parameterValue(k,v)).join(", ");
    return "Grupo "+(i+1)+" · "+filters+" · posição "+readable(g.position);
  }).join(" | ") || "Sem grupos";
  if(key==="dictionaries") return (Array.isArray(value)?value:[]).map((d:any,i:number)=>(d.name || "Dicionário "+(i+1))+": "+(d.terms||[]).join(", ")).join(" | ");
  if(key==="contrast_filters") return Object.entries(value||{}).map(([k,v])=>fieldLabel(k)+": "+parameterValue(k,v)).join(" · ") || "Toda a base";
  if(verbatim.has(key)) return Array.isArray(value) ? value.join(", ") : String(value??"—");
  if(typeof value==="string" && optionNames[value])return optionNames[value];
  return readable(value);
}
export function reviewParameters(params:Record<string,any>={},method?:string):[string,any][] {
  // Historical reference labels can contain usernames. The review uses only IDs.
  const omitted=new Set(["reference_labels","reference_lengths"]);
  if(method==="dictionary" && params.dictionaries?.length){omitted.add("terms");omitted.add("dictionary_name");}
  if(params.target_terms?.length) omitted.add("target_term");
  return Object.entries(params || {}).filter(([key])=>!omitted.has(key));
}
export default function CorpusSummary({ run }: { run: any }) {
  const f = run.filters || {};
  return (
    <aside className="corpus-summary" aria-label="Recorte original da análise">
      <div>
        <strong>Recorte da execução</strong>
        <span>
          {run.document_count != null
            ? formatNumber(run.document_count) + " documentos"
            : "Contagem pendente"}
        </span>
      </div>
      <dl>
        <div>
          <dt>Período</dt>
          <dd>
            {readable(f.start_date) !== "—" ? readable(f.start_date) : "Sem início definido"} →{" "}
            {readable(f.end_date) !== "—" ? readable(f.end_date) : "Sem fim definido"}
          </dd>
        </div>
        <div>
          <dt>Plataformas</dt>
          <dd>{f.platform == null || (Array.isArray(f.platform) && !f.platform.length) ? "Todas" : readable(f.platform)}</dd>
        </div>
        <div>
          <dt>Camada 1</dt><dd>{f.layer1 == null ? "Todas" : (Array.isArray(f.layer1) ? f.layer1 : [f.layer1]).map(researchLabel).join(", ")}</dd></div><div><dt>Camada 2</dt>
          <dd>{f.layer2 == null || (Array.isArray(f.layer2) && !f.layer2.length) ? "Todos os tipos" : readable(f.layer2)}</dd>
        </div>
      </dl>
      {!!Object.keys(f).filter(
        (k) => !["start_date", "end_date", "platform", "layer1", "layer2"].includes(k),
      ).length && (
        <details>
          <summary>Outros filtros registrados</summary>
          <dl>
            {Object.entries(f)
              .filter(
                ([k]) =>
                  !["start_date", "end_date", "platform", "layer1", "layer2"].includes(k),
              )
              .map(([k, v]) => (
                <div key={k}>
                  <dt>{fieldLabel(k)}</dt>
                  <dd>{parameterValue(k,v)}</dd>
                </div>
              ))}
          </dl>
        </details>
      )}
    </aside>
  );
}
