"use client";
import { ScrollableRegion } from "./scrollable-region";
import ResultIntegrity from './result-integrity';
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { methodNames, formatNumber, dimensionNames } from "@/lib/result-export";
import { Heading, Notice, Status } from "./shared";
import { fieldLabel, readable } from "./corpus-summary";
const canonical = (v: any): string =>
  JSON.stringify(
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, canonical(v[k])]),
        )
      : v,
  );
export default function Comparison() {
  const [percent,setPercent] = useState(false);
  const [runs, setRuns] = useState<any[]>([]),
    [results, setResults] = useState<any[]>([]),
    [error, setError] = useState(""),
    [dimension, setDimension] = useState("");
  useEffect(() => {
    let active = true;
    const ids = (new URLSearchParams(location.search).get("ids") || "").split(
      ",",
    );
    if (ids.length !== 2 || ids[0] === ids[1] || ids.some((id) => !id)) {
      setError("Selecione duas análises distintas no histórico.");
      return;
    }
    Promise.all(ids.map((id) => api("/analyses/" + encodeURIComponent(id))))
      .then(async (values) => {
        const data = await Promise.all(
          values.map((v) =>
            v.status === "completed"
              ? api(`/analyses/${encodeURIComponent(v.id)}/results`)
              : Promise.resolve({}),
          ),
        );
        if (active) {
          setRuns(values);
          setResults(data);
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  const dimensions = Object.keys(results[0]?.counts || {}).filter(
    (k) => results[1]?.counts?.[k],
  );
  const selected = dimensions.includes(dimension) ? dimension : dimensions[0];
  const values = [
    ...new Set([
      ...Object.keys(results[0]?.counts?.[selected] || {}),
      ...Object.keys(results[1]?.counts?.[selected] || {}),
    ]),
  ].sort();
  return (
    <>
      <Link className="back-to-analyses" href="/analyses">
        ← Voltar às análises
      </Link>
      <Heading
        title="Comparar análises"
        text="Confira resultados e diferenças de recorte lado a lado."
      />
      {error ? (
        <Notice>{error}</Notice>
      ) : !runs.length ? (
        <p role="status">Carregando as duas análises…</p>
      ) : (
        <>
          <p className="comparison-note">
            Contagens absolutas dependem do tamanho do corpus. Diferenças não
            demonstram efeito causal; tópicos e posições de execuções distintas
            não são automaticamente equivalentes.
          </p>
          <div className="comparison-columns">
            {runs.map((r, i) => (
              <section className="panel" key={r.id}>
                <h2>
                  <Link href={"/analyses/" + r.id}>{r.name}</Link>
                </h2>
                <p>{methodNames[r.analysis_type] || r.analysis_type}</p>
                <Status value={r.status} />
                <ResultIntegrity data={results[i]}/>
                {r.status==='failed'&&<p role="alert">{r.error||'Execução com falha; nenhum resultado disponível.'}</p>}
                <dl>
                  <dt>Documentos</dt>
                  <dd>
                    {r.document_count == null
                      ? "—"
                      : formatNumber(r.document_count)}
                  </dd>
                  <dt>Duração</dt>
                  <dd>
                    {r.duration == null ? "—" : formatNumber(r.duration) + " s"}
                  </dd>
                  <dt>Base</dt>
                  <dd>{r.dataset_id}</dd>
                  <dt>Nós / tópicos</dt>
                  <dd>
                    {results[i].nodes?.length ??
                      results[i].topics?.length ??
                      "Não se aplica"}
                  </dd>
                  {results[i].topics&&<><dt>Documentos em outliers</dt><dd>{results[i].topic_diagnostics?.outlier_documents??results[i].topics.find((t:any)=>t.id===-1)?.count??0}</dd><dt>Tratamento de textos longos</dt><dd>{results[i].model?.long_text_policy?.strategy||r.parameters?.long_text_strategy||'Não registrado'}</dd><dt>Candidatos a revisão por termos compartilhados</dt><dd>{results[i].topic_diagnostics?.overlap_candidates?.length??'Não registrado'}</dd></>}
                </dl>
              </section>
            ))}
          </div>
          <section className="panel comparison-table">
            <h2>O que mudou entre as execuções?</h2>
            <p>Linhas destacadas indicam configurações diferentes.</p>
            <ScrollableRegion className="result-table-scroll" label="Comparação de recortes">
              <table>
                <thead>
                  <tr>
                    <th>Configuração</th>
                    {runs.map((r) => (
                      <th key={r.id}>{r.name}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {["filters", "parameters"].flatMap((group) =>
                    [
                      ...new Set(
                        runs.flatMap((r) => Object.keys(r[group] || {})),
                      ),
                    ].map((key) => {
                      const different =
                        canonical(runs[0][group]?.[key]) !==
                        canonical(runs[1][group]?.[key]);
                      return (
                        <tr
                          key={group + key}
                          className={different ? "comparison-difference" : ""}
                        >
                          <th>
                            {group === "filters" ? "Recorte" : "Parâmetro"} ·{" "}
                            {fieldLabel(key)}
                            {different && <small> Diferente</small>}
                          </th>
                          {runs.map((r) => (
                            <td key={r.id}>{readable(r[group]?.[key])}</td>
                          ))}
                        </tr>
                      );
                    }),
                  )}
                </tbody>
              </table>
            </ScrollableRegion>
          </section>
          {!!dimensions.length && (
            <section className="panel comparison-table">
              <h2>Distribuições do corpus</h2>
              <label><input type="checkbox" checked={percent} onChange={e=>setPercent(e.target.checked)}/> Comparar percentuais dos documentos</label>
              <p>Denominador: total de documentos de cada execução. Categorias multirrótulo podem somar mais de 100%. Ausência de classificação permanece no denominador.</p>
              <label>
                Dimensão comparada
                <select
                  value={selected}
                  onChange={(e) => setDimension(e.target.value)}
                >
                  {dimensions.map((d) => (
                    <option key={d} value={d}>
                      {dimensionNames[d] || d}
                    </option>
                  ))}
                </select>
              </label>
              <ScrollableRegion className="result-table-scroll" label="Diferenças de resultados">
                <table>
                  <thead>
                    <tr>
                      <th>Valor</th>
                      {runs.map((r) => (
                        <th key={r.id}>{r.name}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {values.map((v) => (
                      <tr key={v}>
                        <th>{v}</th>
                        {results.map((r, i) => (
                          <td key={i}>
                            {percent ? (runs[i].document_count > 0 ? formatNumber(100*(r.counts[selected][v]||0)/runs[i].document_count)+'%' : '—') : formatNumber(r.counts[selected][v] || 0)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollableRegion>
            </section>
          )}
        </>
      )}
    </>
  );
}
