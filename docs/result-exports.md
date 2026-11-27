# Visualização e exportação de resultados

Atualização de 18/10/2026.

Na página de uma análise concluída, **Exportar** abre a escolha de formato:

| Formato | Conteúdo |
| --- | --- |
| Markdown (.md) | Relatório com filtros, parâmetros, stopwords, proveniência, resultados e interpretações humanas. Até 200 linhas por tabela; limites aparecem no arquivo. Imagens são baixadas separadamente. |
| PNG | Imagem do gráfico escolhido em resolução 2×, limitada a 8192 pixels por dimensão. Fundo branco, título e contexto incluídos. |
| SVG | O mesmo gráfico em formato vetorial, com estilos incorporados para abrir fora da plataforma. |
| CSV | Todas as linhas da tabela escolhida, sem o limite visual. UTF-8 com BOM, separador vírgula, células protegidas contra interpretação como fórmulas. |
| JSON | Resultado armazenado completo, incluindo atribuições quando existentes, parâmetros e interpretações humanas. Consultado pelo endpoint autenticado de exportação. |
| ZIP | Relatório Markdown com links, todas as tabelas CSV do resultado, JSON completo com anotações pessoais e imagens PNG/SVG dos gráficos atuais. Inclui arquivo explicativo dos limites; não inclui textos brutos. |

As imagens preservam o estado visível do gráfico: dimensão, quantidade de itens, peso mínimo e destaque na rede. Títulos/legendas indicam o recorte. Filtrar a apresentação não modifica resultados ou fonte científica.

## Leitura dos gráficos

- Gráficos de barras ordenados, alturas ajustadas ao número de itens, valores e rótulos legíveis; controle de 12/20/30 itens.
- Distribuições agrupadas por dimensão para evitar painéis repetidos. Painéis podem ocupar a largura completa pelo botão de ampliação.
- Rede com posicionamento determinístico e estático, seleção de nó, filtros de peso e quantidade. Até 80 nós e 250 arestas, com contagem visível; posição não implica distância científica. Rótulos de seis nós prioritários e do selecionado reduzem sobreposição.
- Tabelas de cruzamentos/centralidade com busca e paginação; dados completos continuam exportáveis.
- Textos exibidos em cartões, com classificação, plataforma e leitura integral expansível.
- Nuvem usa raiz da frequência para o tamanho da fonte, declarada na legenda; contagens exatas estão nas barras e CSV.

## Verificação

Onze testes de interface passaram. Os três testes de visualização/exportação foram repetidos após os ajustes finais. Cobertura: conteúdo de Markdown/CSV/JSON, validade SVG, pixels e assinatura PNG, controle da rede e layout móvel sem transbordamento da página. Build de produção e TypeScript aprovados.

Após a atualização Docker, uma análise de rede real já salva foi aberta no navegador. Downloads PNG e Markdown passaram, sem erros de execução no navegador. A imagem exportada foi inspecionada visualmente. Nenhuma análise nova foi criada e a sessão técnica temporária foi removida.
