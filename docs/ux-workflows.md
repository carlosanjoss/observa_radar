# Fluxos de pesquisa — 18/10/2026

## Criação e retomada

O recorte é organizado em base, período, filtros opcionais e prévia. As categorias continuam multirrótulo com semântica OU. O assistente sugere nome por método, plataforma e período, permite edição e usa a sugestão somente se o nome ficar vazio. A revisão apresenta filtros e parâmetros legíveis.

Um rascunho por usuário é sincronizado na conta e salvo no navegador, incluindo base, filtros, método, parâmetros, stopwords e nome. Não armazena documentos, credenciais nem resultados. Ao retomar, começa no recorte e exige nova prévia; nunca reaproveita contagens anteriores. O rascunho é removido após criação bem-sucedida ou descarte. Falhas de sincronização são informadas e a cópia local continua disponível.

## Histórico e comparação

A busca consulta o banco da aplicação por nome ou método. Filtros de status, método e data de criação são aplicados antes da paginação, mantendo o escopo de propriedade existente. Datas de criação usam limites UTC no servidor. `include_total=true` retorna itens, total e paginação; chamadas antigas continuam recebendo lista.

Selecione duas análises no histórico para comparar recorte, parâmetros, contagem de documentos, duração e distribuições que tenham dimensão em comum. Diferenças são destacadas e identificadas por texto. Cada execução mantém seu método e identidade; não são alinhados tópicos, extremos ou comunidades de forma automática. Alterne entre contagens absolutas e percentuais do total de documentos de cada execução; multirrótulos podem somar mais de 100%. A comparação não executa novas análises.

## Resultados e textos

O resumo do recorte permanece visível durante a exploração no desktop. No celular fica no fluxo da página para não ocupar a tela. Gráficos têm alternativa em tabela e atalhos de teclado pelos controles nativos. Barras possuem tabela paginada de 20 valores.

Seleções de plataforma, coleta, autor, Camada 1, Camada 2 e período abrem textos dentro do recorte registrado. A seleção fica explícita e pode ser limpa sem modificar a execução. Tópicos usam suas atribuições armazenadas. Termos usam busca literal, sem alegar equivalência à tokenização lexical. Novas execuções consultam o corpus preservado; execuções antigas sem snapshot informam que a consulta usa a fonte atual.

A busca na rede abrange todos os nós do resultado carregado e mostra até 30 correspondências. Selecionar um nó fora do limite visual o inclui substituindo o último nó exibido. A legenda explica tamanho, peso, setas e cores. O painel do nó lista todas as suas relações armazenadas, paginadas de dez em dez, independentemente do limite de desenho. Posições permanecem determinísticas, sem arraste e sem interpretação científica automática da distância.

## Exportação e preferências

A exportação apresenta prévia: imagem do gráfico para PNG/SVG, primeiros 4.500 caracteres para Markdown, cinco linhas para CSV e descrição do conteúdo para JSON. O JSON completo é obtido somente ao baixar. Mantêm-se os limites documentados em `result-exports.md`.

O menu Visualização permite escolher espaçamento, texto ampliado, disposição dos gráficos e contraste reforçado. Preferências são sincronizadas por conta com cópia local. “Salvar visualização” preserva dimensão, limite e seleção da rede por análise. Existem link para saltar ao conteúdo, foco visível e contenção de foco no menu móvel. Isso não constitui certificação integral WCAG nem substitui avaliação com usuários e tecnologias assistivas.

Projetos privados organizam análises. A aba “Anotações e projeto” registra notas pessoais associadas a gráficos e permite vincular a execução a um projeto. O ZIP reúne relatório, tabelas, JSON e imagens, respeitando os limites de cada formato.

## Verificação

Testes de backend verificam busca anterior à paginação, propriedade, filtros, escape de busca, períodos e interseção do recorte na exploração. Testes de interface cobrem rascunhos, nomes, seleção de gráficos, limpeza, busca, comparação, preferências, downloads e navegação responsiva. Fixtures são isoladas e não alimentam a base científica.
