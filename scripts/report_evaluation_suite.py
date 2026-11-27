import json
from pathlib import Path
root=Path(__file__).resolve().parents[1]
data=json.loads((root/'docs/evaluation-suite-2026-10-19.json').read_text(encoding='utf8'))
lines=['# Avaliações técnicas — 19/10/2026','','Execuções reais na plataforma, solicitadas pelo usuário. Dados lidos de `analise_bert_fonte`, sem escrita na fonte. Análises mantidas na conta Admin, com prefixo `[TESTE]`, no projeto **Avaliações técnicas — 19/10/2026**.','',f"Projeto: `{data['project_id']}`. Corpus técnico: {data['sample_documents']} registros selecionados, até 250 por plataforma entre quatro plataformas disponíveis. A seleção não é probabilística nem representa toda a base.",'','| Avaliação | Documentos | Status | Duração (s) |','|---|---:|---|---:|']
for r in data['runs']:
    lines.append(f"| [{r['name']}](http://localhost:3000/analyses/{r['id']}) | {r['documents']} | {r['status']} | {r.get('seconds') or '—'} |")
    if r.get('error'):lines.append(f"\nFalha registrada em {r['name']}: {r['error']}\n")
lines+=['','## Verificações',f"{sum(bool(c['passed']) for c in data['checks'])} de {len(data['checks'])} verificações passaram: reprodução do snapshot, documentos, JSON, tópicos, união de categorias, cobertura da rede e integridade das posições."]
if data.get('finding'):lines+=['','## Falha encontrada e correção',data['finding'],'A reprodução com status failed é o teste negativo esperado, confirmando que o sistema agora rejeita o resultado inválido. O teste original permanece registrado como evidência e contém uma anotação de alerta.']
lines+=['','## Interpretação','As referências do Wordscores e a orientação do Wordfish são arbitrárias, usadas somente para testar o funcionamento. Não atribuem significado político ou científico aos textos. Nenhuma interpretação humana foi fabricada. Os limites de amostra pertencem a estas avaliações; o limite geral da plataforma continua desativado.']
(root/'docs/evaluation-suite-2026-10-19.md').write_text('\n'.join(lines)+'\n',encoding='utf8')
