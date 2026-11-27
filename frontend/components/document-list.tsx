"use client";
import { useState } from "react";
import { FileText, ChevronDown, ChevronUp } from "lucide-react";
import { Empty, date } from "./shared";
import {researchLabel} from "@/lib/research-labels";

function Document({ row }: { row: any }) {
  const [expanded, setExpanded] = useState(false);
  const text = String(row.text ?? row.text_raw ?? "");
  const long = text.length > 650;
  const categories = Array.isArray(row.layer2)
    ? row.layer2
    : row.layer2
      ? [row.layer2]
      : [];
  return (
    <article className="document-card">
      <header>
        <span className="document-icon">
          <FileText size={17} />
        </span>
        <div>
          <strong>{`Id ${String(row.id || "sem-id").padStart(3, '0')}`}</strong>
          <span>
            {row.platform || "Plataforma não informada"}
            {row.created_at ? ` · ${date(row.created_at)}` : ""}
          </span>
        </div>
        <small>#{row.id}</small>
      </header>
      <p className="document-text">
        {text
          ? expanded || !long
            ? text
            : text.slice(0, 650) + "…"
          : "Texto não disponível na fonte."}
      </p>
      {long && (
        <button
          className="document-expand"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Recolher texto" : "Ler texto completo"}
          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
      )}
      {(row.layer1 != null || categories.length > 0 || row.hate_probability!=null) && (
        <div className="document-labels">
          {row.layer1 != null && (
            <span>Classificação: {researchLabel(row.layer1)}</span>
          )}
          {categories.map((c: any) => (
            <span key={String(c)}>{researchLabel(c)}</span>
          ))}
          {row.hate_probability!=null&&Number.isFinite(Number(row.hate_probability))&&<span>Probabilidade de ódio atribuída pelo modelo: {(Number(row.hate_probability)*100).toFixed(1)}%</span>}
        </div>
      )}
    </article>
  );
}
export default function DocumentList({ rows }: { rows: any[] }) {
  return rows.length ? (
    <div className="document-list">
      {rows.map((row, i) => (
        <Document key={row.id || i} row={row} />
      ))}
    </div>
  ) : (
    <Empty
      title="Nenhum texto disponível"
      text="Confira o recorte ou a página selecionada."
    />
  );
}
