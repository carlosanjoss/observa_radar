"use client";
import { ScrollableRegion } from "./scrollable-region";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  FileText,
  Image as ImageIcon,
  Table2,
  Braces,
  X,
} from "lucide-react";
import { Button } from "./ui/button";
import { api } from "@/lib/api";
import { zipFiles } from "@/lib/zip";
import {
  resultTables,
  markdownReport,
  tableCsv,
  download,
  chartSvg,
  pngFromSvg,
} from "@/lib/result-export";

export default function ExportMenu({
  run,
  data,
  onCharts,
}: {
  run: any;
  data: any;
  onCharts: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState("md");
  const [table, setTable] = useState("");
  const [chart, setChart] = useState("");
  const [charts, setCharts] = useState<{ id: string; title: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [annotations,setAnnotations]=useState<any[]>([]);
  useEffect(()=>{if(!open)return;let active=true;api(`/analyses/${run.id}/annotations`).then(rows=>{if(active)setAnnotations(Array.isArray(rows)?rows:[]);}).catch(()=>{});return()=>{active=false;};},[open,run.id]);
  const [imagePreview, setImagePreview] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const tables = resultTables(data);
  const selectedTable = tables.find((t) => t.id === table);
  const mdPreview = useMemo(
    () =>
      open && format === "md" ? markdownReport(run, data, annotations).slice(0, 4500) : "",
    [open, format, run, data, annotations],
  );
  function currentChart() {
    const card = Array.from(
      document.querySelectorAll<HTMLElement>("[data-chart-id]"),
    ).find((el) => el.dataset.chartId === chart);
    const svg = card?.querySelector<SVGSVGElement>(
      "svg[data-export-svg],svg.recharts-surface",
    );
    if (!svg || !card)
      throw new Error(
        "Gráfico indisponível. Abra a visão geral e tente novamente.",
      );
    return chartSvg(
      svg,
      card.dataset.chartTitle || "Resultado Radar",
      card.dataset.chartCaption || run.name,
    );
  }
  useEffect(() => {
    setImagePreview("");
    if (!open || !["png", "svg"].includes(format) || !chart) return;
    let url = "";
    try {
      url = URL.createObjectURL(currentChart());
      setImagePreview(url);
    } catch {}
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [open, format, chart, charts]);
  useEffect(() => {
    if (open) {
      dialog.current?.showModal();
      setError("");
      setTable(tables[0]?.id || "");
      const timer = setTimeout(() => {
        const found = Array.from(
          document.querySelectorAll<HTMLElement>("[data-chart-id]"),
        )
          .filter((el) =>
            el.querySelector("svg[data-export-svg],svg.recharts-surface"),
          )
          .map((el) => ({
            id: el.dataset.chartId!,
            title: el.dataset.chartTitle!,
          }));
        setCharts(found);
        setChart(found[0]?.id || "");
      }, 150);
      return () => clearTimeout(timer);
    } else dialog.current?.close();
  }, [open]);
  function close() {
    if (!busy) setOpen(false);
  }
  async function save() {
    setBusy(true);
    setError("");
    try {
      const stem = "radar-" + run.id;
      if (format === "zip") {
        const [full, annotations] = await Promise.all([api(`/analyses/${run.id}/export?format=json`), api(`/analyses/${run.id}/annotations`)]);
        const files: {name:string;data:string|Blob}[] = [
          {name:'relatorio.md',data:markdownReport(run,data,annotations)},
          {name:'resultado.json',data:JSON.stringify({...full,validations:run.validations||[],annotations},null,2)},
          {name:'LEIA-ME.md',data:'# Pacote Radar\n\nAs tabelas CSV incluem todas as linhas do resultado. O relatório limita cada tabela a 200 linhas. As imagens representam o recorte visual atual, incluindo limites de nós e categorias. O JSON preserva o resultado completo armazenado. Textos brutos não são incluídos neste pacote.\n'},
          ...tables.map(t=>({name:`tabelas/${t.id}.csv`,data:tableCsv(t)})),
        ];
        for (const card of Array.from(document.querySelectorAll<HTMLElement>('[data-chart-id]'))) {
          const svg=card.querySelector<SVGSVGElement>('svg[data-export-svg],svg.recharts-surface');
          if(!svg) continue;
          const blob=chartSvg(svg,card.dataset.chartTitle||'Radar',card.dataset.chartCaption||run.name);
          files.push({name:`imagens/${card.dataset.chartId}.svg`,data:blob},{name:`imagens/${card.dataset.chartId}.png`,data:await pngFromSvg(blob)});
        }
        files[0].data += '\n\n## Arquivos do pacote\n\n'+files.filter(f=>f.name.startsWith('tabelas/')).map(f=>`- [${f.name}](${f.name})`).join('\n')+'\n\n'+files.filter(f=>f.name.endsWith('.png')).map(f=>`![Gráfico da visualização atual](${f.name})`).join('\n\n');
        download(await zipFiles(files),stem+'.zip');
      } else if (format === "json") {
        const [full, annotations] = await Promise.all([api(`/analyses/${run.id}/export?format=json`),api(`/analyses/${run.id}/annotations`)]);
        download(
          new Blob(
            [
              JSON.stringify(
                { ...full, validations: run.validations || [], annotations },
                null,
                2,
              ),
            ],
            { type: "application/json" },
          ),
          stem + ".json",
        );
      } else if (format === "md")
        download(
          new Blob([markdownReport(run, data, await api(`/analyses/${run.id}/annotations`))], {
            type: "text/markdown;charset=utf-8",
          }),
          stem + ".md",
        );
      else if (format === "csv") {
        const selected = tables.find((t) => t.id === table);
        if (!selected) throw new Error("Selecione uma tabela.");
        download(
          new Blob([tableCsv(selected)], { type: "text/csv;charset=utf-8" }),
          stem + "-" + selected.id + ".csv",
        );
      } else {
        const card = Array.from(
          document.querySelectorAll<HTMLElement>("[data-chart-id]"),
        ).find((el) => el.dataset.chartId === chart);
        const svg = card?.querySelector<SVGSVGElement>(
          "svg[data-export-svg],svg.recharts-surface",
        );
        if (!svg)
          throw new Error(
            "Gráfico indisponível. Feche e abra a exportação na visão geral.",
          );
        const blob = chartSvg(
          svg,
          card!.dataset.chartTitle || "Resultado Radar",
          card!.dataset.chartCaption || run.name,
        );
        download(
          format === "png" ? await pngFromSvg(blob) : blob,
          stem + "-" + chart + "." + format,
        );
      }
      setOpen(false);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button
        disabled={!data}
        onClick={() => {
          onCharts();
          setOpen(true);
        }}
      >
        <Download size={16} />
        Exportar
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
          <path d="m3 4 3 3 3-3" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </Button>
      <dialog
        aria-labelledby="export-title"
        ref={dialog}
        className="export-dialog"
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        onClick={(e) => {
          if (e.target === dialog.current) close();
        }}
      >
        <div className="export-dialog-body">
          <header>
            <div>
              <span className="eyebrow">LEVE SUA ANÁLISE</span>
              <h2 id="export-title">Exportar resultados</h2>
              <p>Escolha o formato adequado para sua pesquisa.</p>
            </div>
            <button
              className="icon-button"
              aria-label="Fechar exportação"
              disabled={busy}
              onClick={close}
            >
              <X size={20} />
            </button>
          </header>
          <div className="export-formats">
            {[
              {id:"zip",name:"Pacote ZIP",hint:"Relatório, imagens e tabelas",icon:Download},
              {
                id: "md",
                name: "Markdown",
                hint: "Relatório e metodologia",
                icon: FileText,
              },
              {
                id: "png",
                name: "PNG",
                hint: "Imagem em alta resolução",
                icon: ImageIcon,
              },
              {
                id: "svg",
                name: "SVG",
                hint: "Gráfico vetorial editável",
                icon: ImageIcon,
              },
              {
                id: "csv",
                name: "CSV",
                hint: "Tabela para planilhas",
                icon: Table2,
              },
              {
                id: "json",
                name: "JSON",
                hint: "Resultado completo",
                icon: Braces,
              },
            ].map((f) => (
              <button
                key={f.id}
                className={format === f.id ? "selected" : ""}
                aria-pressed={format === f.id}
                onClick={() => setFormat(f.id)}
              >
                <f.icon size={20} />
                <strong>{f.name}</strong>
                <small>{f.hint}</small>
              </button>
            ))}
          </div>
          {["png", "svg"].includes(format) && (
            <label className="export-selector">
              Gráfico
              <select value={chart} onChange={(e) => setChart(e.target.value)}>
                {charts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
              <small>
                A imagem preserva o recorte visual e seus limites. Use JSON para
                a rede e os resultados completos.
              </small>
            </label>
          )}
          {format === "csv" && (
            <label className="export-selector">
              Tabela
              <select value={table} onChange={(e) => setTable(e.target.value)}>
                {tables.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} · {t.rows.length.toLocaleString("pt-BR")} linhas
                  </option>
                ))}
              </select>
              <small>
                Exporta todas as linhas da tabela, independentemente dos filtros
                de exibição.
              </small>
            </label>
          )}
          {format === "md" && (
            <p className="export-help">
              Inclui recorte, parâmetros, stopwords, proveniência e
              interpretações humanas. Até 200 linhas por tabela, com limites
              indicados. As imagens são exportadas separadamente.
            </p>
          )}
          {format === "json" && (
            <p className="export-help">
              Inclui o resultado armazenado completo, atribuições de documentos
              quando existentes e interpretações humanas.
            </p>
          )}
          <section className="export-preview" aria-label="Prévia da exportação">
            {format === 'zip' && <p>Inclui Markdown, JSON completo, suas anotações, {tables.length} tabelas CSV e {charts.length} gráficos em PNG e SVG. As imagens respeitam a visualização atual.</p>}
            <h3>Confira antes de baixar</h3>
            <p>
              <strong>{run.name}</strong> · {format.toUpperCase()} ·{" "}
              {run.document_count ?? "—"} documentos na execução
            </p>
            {["png", "svg"].includes(format) &&
              (imagePreview ? (
                <img
                  src={imagePreview}
                  alt="Prévia do gráfico que será exportado"
                />
              ) : (
                <p>Preparando prévia do gráfico…</p>
              ))}
            {format === "md" && (
              <>
                <ScrollableRegion className="export-text-scroll" label="Texto da prévia Markdown">
                  <pre>{mdPreview}</pre>
                </ScrollableRegion>
                <small>
                  Prévia dos primeiros 4.500 caracteres. O arquivo inclui até
                  200 linhas por tabela.
                </small>
              </>
            )}
            {format === "csv" && selectedTable && (
              <>
                <p>
                  {selectedTable.rows.length} linhas serão exportadas. Prévia de
                  até 5 linhas:
                </p>
                <ScrollableRegion className="result-table-scroll" label="Prévia dos dados CSV">
                  <table>
                    <thead>
                      <tr>
                        {Object.keys(selectedTable.rows[0] || {}).map((k) => (
                          <th key={k}>{k}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {selectedTable.rows.slice(0, 5).map((row, i) => (
                        <tr key={i}>
                          {Object.keys(selectedTable.rows[0] || {}).map((k) => (
                            <td key={k}>
                              {typeof row[k] === "object"
                                ? JSON.stringify(row[k])
                                : String(row[k] ?? "")}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ScrollableRegion>
              </>
            )}
            {format === "json" && (
              <>
                <p>
                  O download consulta a versão completa armazenada. Inclui
                  configurações, resultados, proveniência e interpretações;
                  atribuições de documentos quando disponíveis.
                </p>
                <ul>
                  {tables.map((t) => (
                    <li key={t.id}>
                      {t.title}: {t.rows.length} registros visíveis no resultado
                    </li>
                  ))}
                </ul>
                <small>
                  Esta prévia descreve o conteúdo; atribuições completas são
                  carregadas ao baixar.
                </small>
              </>
            )}
          </section>
          {error && (
            <p role="alert" className="export-error">
              {error}
            </p>
          )}
          <footer>
            <Button variant="outline" disabled={busy} onClick={close}>
              Cancelar
            </Button>
            <Button
              disabled={
                busy ||
                (["png", "svg"].includes(format) && !chart) ||
                (format === "csv" && !table)
              }
              onClick={save}
            >
              <Download size={16} />
              {busy ? "Preparando arquivo…" : "Baixar " + format.toUpperCase()}
            </Button>
          </footer>
        </div>
      </dialog>
    </>
  );
}
