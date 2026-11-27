# Correções a partir das avaliações — 19/10/2026

## Evidência

A avaliação Wordfish `ee91ef81-0e91-48a0-b653-f15a7a251458` terminou com status `completed`, mas suas 80 posições eram nulas. O teste de reprodução após a primeira correção passou a rejeitar esse resultado. O problema observado é de validade numérica; não há evidência suficiente para atribuir uma causa científica específica à falha de ajuste.

O corpus preservado possui 80 unidades, 389 termos, 99 termos presentes em mais de uma unidade, nenhuma unidade vazia e 80 vetores de contagem distintos. As duas unidades escolhidas para orientação não são idênticas. Não alteramos o corpus ou a orientação para forçar um resultado.

## Correções e melhorias

- Validação compartilhada para Wordfish e Wordscores: exige posições finitas, uma unidade identificada por posição, ausência de duplicatas e correspondência com as unidades de entrada. Zero continua válido; `null`, booleanos, infinitos, unidades faltantes ou inesperadas não são aceitos.
- Unidades sem vocabulário após tokenização e stopwords recebem uma mensagem específica antes de chamar o R.
- Diagnóstico do vocabulário: quantidade de unidades, termos, termos compartilhados e componentes conectados por termos em comum. Resultados válidos registram esse diagnóstico; falhas numéricas incluem um resumo para orientar a revisão do recorte.
- Resultados antigos são verificados na leitura da API. O status e os valores originais persistidos permanecem preservados; o campo `integrity` informa se as posições são utilizáveis.
- Gráficos de posições inválidas são ocultados com um alerta explícito. Nenhuma posição ausente é transformada em zero. A comparação também mostra o diagnóstico.
- Markdown leva o alerta no início. CSV/ZIP incluem a tabela de integridade; JSON e o CSV da API levam o diagnóstico junto aos valores originais.
- Execuções com falha mostram orientação para revisar recorte e parâmetros. A interface explica que repetir mantém o corpus e os parâmetros, evitando sugerir que uma repetição idêntica necessariamente resolverá o problema.
- A etapa de execução é atualizada para “Falha na execução” ao registrar um erro.

## Validação

- Backend: 42 testes aprovados.
- Interface: 23 testes passaram na primeira rodada; os dois restantes passaram na repetição após corrigir um seletor ambíguo do teste de alerta. Um teste do formulário teve timeout transitório, sem alteração no código do formulário.
- TypeScript aprovado.
- Runtime real R/quanteda: Wordscores e Wordfish produziram seis posições finitas no corpus sintético de referência.
- Build de produção e atualização Docker concluídos. Verificação em `localhost:3000` passou: projeto com 16 avaliações preservadas, alerta no Wordfish original, gráfico inválido ausente, aviso no Markdown e orientação na execução com falha. Nenhum erro de JavaScript observado.

## Limite da correção

Validade numérica não comprova validade científica ou convergência adequada. A correção impede apresentar um ajuste inválido como utilizável e oferece diagnóstico. A execução Wordfish original continua inválida e não deve ser interpretada. Referências e orientação arbitrárias das avaliações são apenas instrumentos de teste.
