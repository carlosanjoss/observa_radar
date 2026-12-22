"use client";
import { useState } from "react";
import { FileText, ChevronDown, ChevronUp } from "lucide-react";
import { Empty, date } from "./shared";
import {researchLabel} from "@/lib/research-labels";

type MarkProps={marks?:string[];onMark?:(id:string)=>void;disabled?:boolean};
function highlighted(text:string,hits:string[]){
  const terms=[...new Set(hits.filter(Boolean))].sort((a,b)=>b.length-a.length);
  if(!terms.length)return text;
  const pattern=terms.map(t=>t.replace(/[.*+?^\${}()|[\]\\]/g,"\\$&")).join("|");
  return text.split(new RegExp("(?<![\\p{L}\\p{N}])("+pattern+")(?![\\p{L}\\p{N}])","gu")).map((part,i)=>i%2?<mark key={i}>{part}</mark>:part);
}
function Document({row,marks,onMark,disabled}:{row:any}&MarkProps){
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
        {text?highlighted(expanded||!long?text:text.slice(0,650)+"…",row.highlights||[]):"Texto não disponível na fonte."}
      </p>
      {row.dictionaries&&<p>{row.dictionaries.join(", ")} · {row.groups.map((g:string)=>g.split(" × ").map(researchLabel).join(" × ")).join(", ")}</p>}
      {row.hit_count!=null&&<small>{row.hit_count} ocorrência(s)</small>}
      {"topic_score" in row&&<p>Peso do tópico · {row.topic_score==null?"Indisponível":Number(row.topic_score).toLocaleString("pt-BR",{maximumFractionDigits:4})}</p>}
      {onMark&&<label><input type="checkbox" checked={marks?.includes(String(row.id))||false} disabled={disabled} onChange={()=>onMark(String(row.id))}/> Marcar para leitura qualitativa</label>}
      {long && (
        <button
          className="document-expand"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Recolher texto" : "Ler texto completo"}
          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
      )}
      {(row.layer1 != null || row.layer3 != null || categories.length > 0 || row.hate_probability!=null) && (
        <div className="document-labels">
          {row.layer1 != null && (
            <span>Classificação: {researchLabel(row.layer1)}</span>
          )}
          {categories.map((c: any) => (
            <span key={String(c)}>{researchLabel(c)}</span>
          ))}
          {row.layer3!=null&&<span>Hostilidade: {researchLabel(row.layer3)}</span>}
          {row.hate_probability!=null&&Number.isFinite(Number(row.hate_probability))&&<span>Chance de ser ódio estimada pelo modelo: {(Number(row.hate_probability)*100).toFixed(1)}%</span>}
        </div>
      )}
    </article>
  );
}
export default function DocumentList({ rows,...props }: { rows: any[] }&MarkProps) {
  return rows.length ? (
    <div className="document-list">
      {rows.map((row, i) => (
        <Document key={row.id || i} row={row} {...props} />
      ))}
    </div>
  ) : (
    <Empty
      title="Nenhum texto disponível"
      text="Confira o recorte ou a página selecionada."
    />
  );
}
