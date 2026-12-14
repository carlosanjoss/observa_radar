"use client";

import { useId, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "./ui/button";

const fieldGroups = [
  {
    title: "Conteúdo e metadados",
    fields: [
      ["text", "Texto", "Conteúdo da publicação ou do comentário que será analisado."],
      ["created_at", "Data de publicação", "Quando o conteúdo foi publicado, como 31/10/2026."],
      ["platform", "Plataforma", "Rede ou serviço de origem, como YouTube ou Telegram."],
      ["author", "Autor", "Nome ou identificador de quem publicou, como usuario_42."],
      ["collection", "Coleta", "Nome ou código que agrupa registros da mesma coleta, como lote_01."],
    ],
  },
  {
    title: "Classificação",
    fields: [
      ["layer1", "Classificação (Camada 1)", "Resultado do modelo para o texto, como ódio ou não ódio."],
      ["human_layer1", "Rótulo humano (Camada 1)", "Anotação de referência feita por uma pessoa para comparar com o modelo."],
      ["model_version", "Versão do modelo", "Identificador da versão que gerou a classificação, como BERT_v2."],
      ["layer2", "Categoria (Camada 2)", "Tipo de ódio atribuído ao texto, como racismo ou sexismo."],
      ["layer3", "Camada 3", "Nível de hostilidade atribuído ao texto, de N1 a N5."],
      ["layer4", "Camada 4", "Rótulo da dimensão discursiva já atribuído ao texto, por exemplo, pela análise NLI."],
    ],
  },
  {
    title: "Interações",
    fields: [
      ["source_id", "Origem da interação", "Identificador de quem iniciou a interação, como o autor da resposta."],
      ["target_id", "Destino da interação", "Identificador de quem recebeu a interação, como o autor da mensagem respondida."],
    ],
  },
] as const;

type Sample = { columns: string[]; samples: string[][] };
type ImportedDataset = { id: string; display_name: string };
const MIB = 1024 * 1024;
const MAX_CSV_MIB = 512;

function importFile(query: URLSearchParams, file: File, mapping: Record<string, number>, progress: (value: number) => void) {
  return new Promise<{ dataset: ImportedDataset }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/datasets/csv?${query}`);
    xhr.responseType = "json";
    xhr.setRequestHeader("Content-Type", "text/csv");
    xhr.setRequestHeader("X-CSV-Mapping", JSON.stringify(mapping));
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) progress(Math.round(event.loaded / event.total * 100));
    };
    xhr.upload.onload = () => progress(100);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300 && xhr.response?.dataset) resolve(xhr.response);
      else reject(new Error(xhr.response?.detail || "Falha ao importar o CSV."));
    };
    xhr.onerror = () => reject(new Error("A conexão caiu durante o envio do CSV."));
    xhr.send(file);
  });
}

export function CsvSource({ onImport }: { onImport: (dataset: ImportedDataset) => void }) {
  const prefix = useId();
  const [file, setFile] = useState<File | null>(null);
  const [separator, setSeparator] = useState("comma");
  const [sample, setSample] = useState<Sample | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [mapping, setMapping] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");

  const incompleteEdge = (mapping.source_id === undefined) !== (mapping.target_id === undefined);
  const wideColumns = sample?.columns.map((_, i) =>
    sample.samples.some(row => row[i]?.length > 48));

  function resetPreview() {
    setSample(null);
    setExpanded(false);
    setMapping({});
    setError("");
  }

  async function upload(importing: boolean) {
    if (!file) return;
    if (file.size > MAX_CSV_MIB * MIB) {
      setError(`O CSV deve ter até ${MAX_CSV_MIB} MiB.`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const query = new URLSearchParams({ filename: file.name, separator });
      if (importing) {
        setProgress(0);
        const result = await importFile(query, file, mapping, setProgress);
        onImport(result.dataset);
      } else {
        let body: Blob = file;
        if (file.size > MIB) {
          const prefix = new Uint8Array(await file.slice(0, MIB).arrayBuffer());
          const end = Math.max(prefix.lastIndexOf(10), prefix.lastIndexOf(13));
          if (end < 0) throw new Error("O cabeçalho deve terminar na primeira linha do CSV.");
          body = file.slice(0, end + 1);
          query.set("partial", "true");
        }
        setSample(await api<Sample>(`/datasets/csv?${query}`, {
          method: "POST", body, headers: { "Content-Type": "text/csv" },
        }));
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Falha ao ler o CSV.");
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  return (
    <div className="csv-source">
      <p>Use um CSV de até {MAX_CSV_MIB} MiB com os nomes das colunas na primeira linha.</p>
      <div className="csv-fields">
        <label>Arquivo CSV
          <input type="file" accept=".csv,text/csv" disabled={busy} onChange={(event) => {
            setFile(event.target.files?.[0] ?? null);
            resetPreview();
          }} />
        </label>
        <label>Separador
          <select value={separator} disabled={busy} onChange={(event) => {
            setSeparator(event.target.value);
            resetPreview();
          }}>
            <option value="comma">Vírgula (,)</option>
            <option value="semicolon">Ponto e vírgula (;)</option>
            <option value="tab">Tabulação</option>
          </select>
        </label>
      </div>
      {!sample && <Button type="button" variant="outline" disabled={!file || busy} onClick={() => upload(false)}>Ler colunas</Button>}
      {sample && (
        <>
          <details>
            <summary>Ver amostra do arquivo</summary>
            <div className="csv-sample-info">
              <span>{sample.columns.length} {sample.columns.length === 1 ? "coluna" : "colunas"} · Até 160 caracteres por célula</span>
              {wideColumns?.some(Boolean) && (
                <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                  {expanded ? "Compactar amostra" : "Expandir textos da amostra"}
                </button>
              )}
            </div>
            <div className="csv-preview" tabIndex={0} role="region" aria-label="Amostra do CSV">
              {sample.samples.length === 0 ? <p>O início do arquivo contém o cabeçalho. Os registros serão lidos na importação.</p> : <table>
                <thead><tr>{sample.columns.map((name, index) => (
                  <th scope="col" key={name} className={wideColumns?.[index] ? "csv-wide" : undefined}>{name}</th>
                ))}</tr></thead>
                <tbody>{sample.samples.map((row, rowIndex) => (
                  <tr key={rowIndex}>{row.map((value, index) => (
                    <td key={index}><span className={!expanded && wideColumns?.[index] ? "csv-clamp" : undefined}>{value}</span></td>
                  ))}</tr>
                ))}</tbody>
              </table>}
            </div>
          </details>
          <h4>Escolha as colunas da análise</h4>
          <p>
            Deixe <strong>Não usar</strong> para ignorar um campo. Análises textuais exigem <strong>Texto</strong>.
            Para analisar redes, selecione <strong>Origem</strong> e <strong>Destino</strong> juntos.
            Os demais campos são opcionais conforme a análise.
          </p>
          {fieldGroups.map(group => (
            <fieldset key={group.title} className="csv-group">
              <legend>{group.title}</legend>
              <div className="csv-fields">
                {group.fields.map(([name, label, hint]) => (
                  <div className="csv-field" key={name}>
                    <label htmlFor={`${prefix}-${name}`}>{label}</label>
                    <select id={`${prefix}-${name}`} aria-describedby={`${prefix}-${name}-hint`}
                      value={mapping[name] ?? ""} disabled={busy} onChange={(event) => {
                        const value = event.target.value;
                        setMapping((previous) => {
                          const next = { ...previous };
                          if (value === "") delete next[name];
                          else next[name] = Number(value);
                          return next;
                        });
                      }}>
                      <option value="">Não usar</option>
                      {sample.columns.map((column, index) => <option key={column} value={index}>{column}</option>)}
                    </select>
                    <small id={`${prefix}-${name}-hint`}>{hint}</small>
                  </div>
                ))}
              </div>
              {group.fields.some(([name]) => name === "human_layer1") && mapping.human_layer1 !== undefined && (
                <p role="status">Para avaliar o modelo, use três colunas distintas para Classificação, Rótulo humano e Versão do modelo.</p>
              )}
            </fieldset>
          ))}
          {incompleteEdge && <p role="status">Para importar as interações, escolha a origem e o destino.</p>}
          <Button type="button" disabled={busy || incompleteEdge || !Object.keys(mapping).length} onClick={() => upload(true)}>Importar e usar na análise</Button>
        </>
      )}
      {busy && <p role="status">{progress === null ? "Lendo cabeçalho…" : progress < 100 ? `Enviando CSV… ${progress}%` : "Arquivo enviado. Importando os registros…"}</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
