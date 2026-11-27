"""Dicionários temáticos do pesquisador."""
import re
from collections import Counter, defaultdict
from typing import Any


def tokenize(text: str) -> list[str]:
    return re.findall(r"\S+", text.lower())


def dictionary(records: list[dict], parameters: dict) -> dict[str, Any]:
    name = (parameters.get("dictionary_name") or "Dicionário sem nome").strip()
    raw_terms = parameters.get("terms", [])
    dimension = parameters.get("dimension", "platform")
    text_field = parameters.get("text_field", "text")

    if not raw_terms:
        raise ValueError("Informe ao menos um termo para o dicionário temático.")

    terms = [t.strip().lower() for t in raw_terms if t.strip()]
    if not terms:
        raise ValueError("Informe ao menos um termo válido para o dicionário temático.")

    # Conta ocorrências de cada termo por valor da dimensão
    counts: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    total_by_dim: dict[str, int] = defaultdict(int)
    docs_with_term_by_dim: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))

    for rec in records:
        dim_value = str(rec.get(dimension) or "Não informado")
        text = rec.get(text_field) or ""
        tokens = set(tokenize(text))
        total_by_dim[dim_value] += 1

        for term in terms:
            # Busca exata como token (palavra inteira)
            if term in tokens:
                counts[dim_value][term] += 1
                docs_with_term_by_dim[dim_value][term] += 1
            # Busca como substring para termos compostos
            elif " " in term and term in text.lower():
                counts[dim_value][term] += text.lower().count(term)
                docs_with_term_by_dim[dim_value][term] += 1

    # Monta resultado por termo
    term_results = []
    for term in terms:
        per_dim = []
        total_count = 0
        for dim_value in sorted(total_by_dim.keys()):
            c = counts.get(dim_value, {}).get(term, 0)
            total = total_by_dim.get(dim_value, 0)
            per_dim.append({
                "dimension_value": dim_value,
                "count": c,
                "documents_with_term": docs_with_term_by_dim.get(dim_value, {}).get(term, 0),
                "total_documents": total,
                "frequency": round(c / max(1, total), 4) if total else 0,
            })
            total_count += c
        term_results.append({
            "term": term,
            "total_count": total_count,
            "by_dimension": per_dim,
        })

    # Total geral por dimensão
    dimension_summary = []
    for dim_value in sorted(total_by_dim.keys()):
        total_count = sum(counts.get(dim_value, {}).values())
        dimension_summary.append({
            "dimension_value": dim_value,
            "total_terms_found": total_count,
            "total_documents": total_by_dim[dim_value],
        })

    return {
        "analysis_type": "dictionary",
        "dictionary_name": name,
        "dimension": dimension,
        "terms": terms,
        "results": term_results,
        "dimension_summary": dimension_summary,
        "total_documents": len(records),
        "notes": [
            f"Dicionário “{name}” com {len(terms)} termo(s).",
            "Contagem por ocorrência de cada termo nos textos do recorte, agrupada por " + dimension + ".",
            "Termos compostos são buscados como substring; termos simples como palavra inteira (token).",
        ],
    }
