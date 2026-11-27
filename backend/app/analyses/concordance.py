"""Concordância e colocações de termo-alvo."""
import re
from collections import Counter
from typing import Any


def tokenize(text: str) -> list[str]:
    return re.findall(r"\S+", text.lower())


def concordance(records: list[dict], parameters: dict) -> dict[str, Any]:
    target_term = (parameters.get("target_term") or "").strip().lower()
    window = int(parameters.get("window", 5))
    max_examples = int(parameters.get("max_examples", 50))
    text_field = parameters.get("text_field", "text")

    if not target_term:
        raise ValueError("Informe o termo-alvo para a concordância.")

    examples: list[dict] = []
    collocates: Counter[str] = Counter()

    for rec in records:
        text = rec.get(text_field) or ""
        text_lower = text.lower()
        tokens = tokenize(text)
        target_words = target_term.split()
        target_len = len(target_words)

        # Busca eficiente: encontra posições do termo-alvo no texto
        search_from = 0
        while True:
            pos = text_lower.find(target_term, search_from)
            if pos == -1:
                break
            # Verifica se é uma palavra inteira (não parte de outra palavra)
            start_ok = pos == 0 or text_lower[pos - 1] in ' \t\n\r.,;:!?"\'()[]{}'
            end = pos + len(target_term)
            end_ok = end >= len(text_lower) or text_lower[end] in ' \t\n\r.,;:!?"\'()[]{}'
            if start_ok and end_ok:
                # Descobre qual índice de token corresponde a esta posição
                char_pos = 0
                token_idx = 0
                for i, t in enumerate(tokens):
                    if char_pos <= pos < char_pos + len(t):
                        token_idx = i
                        break
                    char_pos += len(t) + 1  # +1 para o espaço entre tokens

                left_tokens = tokens[max(0, token_idx - window):token_idx]
                right_tokens = tokens[token_idx + target_len:token_idx + target_len + window]
                examples.append({
                    "left": " ".join(left_tokens),
                    "term": " ".join(tokens[token_idx:token_idx + target_len]),
                    "right": " ".join(right_tokens),
                    "document_id": rec.get("id"),
                    "platform": rec.get("platform"),
                    "created_at": str(rec.get("created_at")) if rec.get("created_at") else None,
                })
                # Colocação: palavras na janela ao redor do termo
                ctx = left_tokens + right_tokens
                for t in ctx:
                    if t != target_term:
                        collocates[t] += 1

            search_from = pos + 1

            if len(examples) >= max_examples * 2:
                break

    examples = examples[:max_examples]
    top_collocates = [
        {"term": term, "frequency": count}
        for term, count in collocates.most_common(int(parameters.get("max_collocates", 30)))
    ]

    return {
        "analysis_type": "concordance",
        "target_term": target_term,
        "window": window,
        "total_matches": len(examples),
        "examples": examples,
        "collocates": top_collocates,
        "notes": [
            f"Encontradas {len(examples)} ocorrências do termo “{target_term}” (amostradas até {max_examples}).",
            "Colocações são as palavras que aparecem na janela de ±{window} palavras ao redor do termo-alvo.".format(window=window),
        ],
    }
