# Avaliações técnicas — 19/10/2026

Execuções reais na plataforma, solicitadas pelo usuário. Dados lidos de `analise_bert_fonte`, sem escrita na fonte. Análises mantidas na conta Admin, com prefixo `[TESTE]`, no projeto **Avaliações técnicas — 19/10/2026**.

Projeto: `9daacd9c-94a5-432f-be7a-6cc8d6e977d7`. Corpus técnico: 1000 registros selecionados, até 250 por plataforma entre quatro plataformas disponíveis. A seleção não é probabilística nem representa toda a base.

| Avaliação | Documentos | Status | Duração (s) |
|---|---:|---|---:|
| [[TESTE] Descritiva mensal — todas as plataformas](http://localhost:3000/analyses/9ea830a8-4010-421b-81d8-83a784134ad2) | 1000 | completed | 0.928635 |
| [[TESTE] Descritiva diária — classificação](http://localhost:3000/analyses/67c2cadb-a18e-4412-94dd-e7d03076ef59) | 1000 | completed | 0.389912 |
| [[TESTE] Camada 2 — um tipo](http://localhost:3000/analyses/ff97749d-961e-4ed2-bdef-69eba78ce537) | 22 | completed | 0.245748 |
| [[TESTE] Camada 2 — dois tipos (união)](http://localhost:3000/analyses/df9b43da-e004-4e4b-a4cd-468110ec1e6b) | 23 | completed | 0.261642 |
| [[TESTE] Rede — facebook](http://localhost:3000/analyses/81dcb071-fa60-4965-b4ab-f5b0596a4fa0) | 250 | completed | 0.958145 |
| [[TESTE] Rede — instagram](http://localhost:3000/analyses/279ff2ee-c6db-46e1-a6b3-e22730436e88) | 250 | completed | 1.311855 |
| [[TESTE] Lexical — janela 3](http://localhost:3000/analyses/c3465983-9a33-449a-9fa8-1909ccd15b3d) | 200 | completed | 1.08458 |
| [[TESTE] Lexical — janela 8](http://localhost:3000/analyses/c7f1ef97-e2df-4ba6-bf4a-7f0ae9f8eae8) | 200 | completed | 0.859689 |
| [[TESTE] LDA — 3 tópicos](http://localhost:3000/analyses/140bf704-6a10-40cf-984b-74bbf8716799) | 200 | completed | 4.33975 |
| [[TESTE] LDA — 6 tópicos](http://localhost:3000/analyses/79fb40d4-3972-4d9e-81e4-5796ebc9aa56) | 200 | completed | 3.524247 |
| [[TESTE] BERTopic — textos completos em trechos](http://localhost:3000/analyses/91a53de0-1bb3-441c-86a6-8d469c2ca876) | 100 | completed | 44.204059 |
| [[TESTE] BERTopic — início do texto (comparação)](http://localhost:3000/analyses/552f35cb-1c8e-4dc4-934b-8322447a0b2c) | 100 | completed | 23.009912 |
| [[TESTE] Wordscores — referências técnicas arbitrárias](http://localhost:3000/analyses/1a5d0c82-0387-4d99-967b-6fcd04a54085) | 80 | completed | 4.107191 |
| [[TESTE] Wordfish — orientação técnica arbitrária](http://localhost:3000/analyses/ee91ef81-0e91-48a0-b653-f15a7a251458) | 80 | completed | 2.297818 |
| [[TESTE] Descritiva mensal — todas as plataformas (reprodução)](http://localhost:3000/analyses/d7ef1948-ccf9-41d4-8eb4-ec00ad46ed8b) | 1000 | completed | 0.092522 |
| [[TESTE] Wordfish — orientação técnica arbitrária (reprodução)](http://localhost:3000/analyses/e9666782-bbdb-4405-b4c1-0aa5d319dd6f) | 80 | failed | 2.096401 |

Falha registrada em [TESTE] Wordfish — orientação técnica arbitrária (reprodução): Escalonamento não produziu posições finitas para todas as unidades. Revise o vocabulário compartilhado, o recorte e as referências ou orientação; o resultado não pode ser interpretado.


## Verificações
30 de 31 verificações passaram: reprodução do snapshot, documentos, JSON, tópicos, união de categorias, cobertura da rede e integridade das posições.

## Falha encontrada e correção
Wordfish original: 80 posições nulas indevidamente marcadas como sucesso. Guard de finitude e completude corrigido; reprodução deve falhar explicitamente. Evidência original preservada com anotação.
A reprodução com status failed é o teste negativo esperado, confirmando que o sistema agora rejeita o resultado inválido. O teste original permanece registrado como evidência e contém uma anotação de alerta.

## Interpretação
As referências do Wordscores e a orientação do Wordfish são arbitrárias, usadas somente para testar o funcionamento. Não atribuem significado político ou científico aos textos. Nenhuma interpretação humana foi fabricada. Os limites de amostra pertencem a estas avaliações; o limite geral da plataforma continua desativado.
