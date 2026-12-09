"""Comparação de recortes: palavras-chave de contraste entre dois recortes."""
import re
from collections import Counter
from typing import Any


def tokenize(text: str) -> list[str]:
    return re.findall(r"\S+", text.lower())


def contrast(records_a: list[dict], records_b: list[dict], parameters: dict) -> dict[str, Any]:
    top_n = int(parameters.get("top_n", 30))
    text_field = parameters.get("text_field", "text")
    stopwords = set(t.lower() for t in (parameters.get("stopwords") or []))
    label_a = parameters.get("label_a", "Recorte A")
    label_b = parameters.get("label_b", "Recorte B")

    def count_tokens(records: list[dict]) -> Counter[str]:
        c = Counter()
        total_docs = 0
        docs_with_term: Counter[str] = Counter()
        for rec in records:
            text = rec.get(text_field) or ""
            tokens = tokenize(text)
            total_docs += 1
            seen = set()
            for t in tokens:
                if t in stopwords or len(t) < 2:
                    continue
                c[t] += 1
                if t not in seen:
                    docs_with_term[t] += 1
                    seen.add(t)
        return c, total_docs, docs_with_term

    freq_a, docs_a, docs_a_with = count_tokens(records_a)
    freq_b, docs_b, docs_b_with = count_tokens(records_b)

    all_terms = set(freq_a.keys()) | set(freq_b.keys())

    results = []
    for term in all_terms:
        fa = freq_a.get(term, 0)
        fb = freq_b.get(term, 0)
        # Proporção por documento (frequência relativa)
        da, db = docs_a_with[term], docs_b_with[term]
        pa = da / max(1, docs_a)
        pb = db / max(1, docs_b)
        # Diferença absoluta de proporção
        diff = pa - pb
        # Razão de chances simplificada (com suavização de Laplace)
        odds_a = (da + 1) / (docs_a - da + 1)
        odds_b = (db + 1) / (docs_b - db + 1)
        odds_ratio = odds_a / odds_b
        results.append({
            "term": term,
            "freq_a": fa,
            "freq_b": fb,
            "docs_a": docs_a_with.get(term, 0),
            "docs_b": docs_b_with.get(term, 0),
            "prop_a": round(pa, 6),
            "prop_b": round(pb, 6),
            "difference": round(diff, 6),
            "odds_ratio": round(odds_ratio, 4),
            "more_in": label_a if diff > 0 else (label_b if diff < 0 else "igual"),
        })

    # Ordena por diferença absoluta decrescente
    results.sort(key=lambda x: (-abs(x["difference"]), x["term"]))
    results = results[:top_n]

    return {
        "analysis_type": "contrast",
        "label_a": label_a,
        "label_b": label_b,
        "docs_a": docs_a,
        "docs_b": docs_b,
        "top_n": top_n,
        "results": results,
        "notes": [
            f"Comparação entre “{label_a}” ({docs_a} documentos) e “{label_b}” ({docs_b} documentos).",
            "Palavras ordenadas pela diferença absoluta de proporção entre os recortes.",
            "Odds ratio > 1 indica a palavra é mais provável no Recorte A; < 1 no Recorte B.",
        ],
    }
