"use client";
import { dimensionNames, formatNumber } from "@/lib/result-export";
import { researchLabel } from "@/lib/research-labels";
export const fieldLabel = (key: string) =>
  dimensionNames[key] ||
  (
    {
      start_date: "Data inicial",
      end_date: "Data final",
      keyword: "Palavra-chave",
      period: "Agrupamento temporal",
      n_topics: "Número de tópicos",
      min_topic_size: "Tamanho mínimo do tópico",
      min_frequency: "Frequência mínima",
      max_terms: "Máximo de termos",
      target_term:"Termo-alvo",target_terms:"Termos-alvo",max_examples:"Exemplos por página",reference_labels:"Rótulos de referência",unit_identity:"Identificação da unidade",reference_groups:"Grupos de referência",cross_dimensions:"Dimensões do cruzamento",window: "Janela de contexto",
      seed: "Semente",
      unit: "Unidade",
      stopwords: "Palavras ignoradas",
      references: "Referências",
      direction: "Orientação",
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
          <dd>{readable(f.platform || "Todas")}</dd>
        </div>
        <div>
          <dt>Camada 1</dt><dd>{f.layer1 == null ? "Todas" : (Array.isArray(f.layer1) ? f.layer1 : [f.layer1]).map(researchLabel).join(", ")}</dd></div><div><dt>Camada 2</dt>
          <dd>{readable(f.layer2 || "Todos os tipos")}</dd>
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
                  <dd>{readable(v)}</dd>
                </div>
              ))}
          </dl>
        </details>
      )}
    </aside>
  );
}
