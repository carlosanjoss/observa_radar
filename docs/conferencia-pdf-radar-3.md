# Conferência item a item da plataforma Radar

9 de dezembro de 2026 · Versão local em localhost:3000 · Documento de referência: Modificações plataforma análise Radar 3, oito páginas.

**75 itens atendidos, 14 parciais e 1 sem comprovação no caso original.** São 90 pedidos na ordem do documento, incluindo reiterações. O intertítulo “escolha da análise” foi tratado como título. As quatro instruções sem marcador ao fim da p. 8 foram contadas separadamente. A p. 7 contém exclusivamente uma captura.

“Atendido” indica que o comportamento foi localizado na implementação atual ou exercitado. A coluna de evidência especifica a base de cada parecer. “Parcial” inclui restrições de cobertura explicitadas em cada linha. “Sem comprovação” identifica o incidente cujo resultado original não foi reproduzido.

**Verificações desta conferência.** A API local respondeu com status ok. Passaram 63 testes de backend e 34 de navegador. Os testes de navegador usam respostas de API controladas. Também abri a interface servida em localhost:3000 a 390 × 844 com respostas controladas para verificar o alerta de falha e o dicionário com zero e um termo encontrado. Os testes não constituem avaliação com pesquisadores.

**Prioridade de correção.** Completar a cobertura da contagem de abstenções e conferir privacidade de saídas históricas. Reproduzir separadamente as falhas de posicionamento com as referências originais. Na interface, alinhar o tamanho de página de concordância à revisão, impedir que preferências salvas substituam a dimensão inicial por uma filtrada e traduzir os valores internos dos parâmetros.

## Página 1

| Item | Pedido | Parecer | Evidência ou diferença |
|---|---|---|---|
| 1.01 | Caixas de seleção de plataforma e camadas 1–3 | Atendido | FilterChoices cria uma caixa por valor disponível, inclusive para a plataforma. |
| 1.02 | Selecionar todas e limpar cada grupo | Atendido | Os dois controles existem em cada grupo. Limpar inclui também os registros sem valor. |
| 1.03 | Ocultar ABSTAIN e informar sua contagem | Parcial | O filtro de Camada 3 oculta o valor. A nota depende de counts.layer3 e data.total. Métodos como exploração lexical não fornecem esse resumo. |
| 1.04 | Trocar “Não hate” por “Não ódio” | Atendido | researchLabel traduz a grafia citada e variantes nos filtros. Isso altera a apresentação, sem reclassificar registros. |
| 1.05 | Um ícone por método | Atendido | O catálogo usa oito ícones distintos para as oito opções. |
| 1.06 | Descrições curtas e consistentes | Atendido | O catálogo descreve o que se descobre, inclusive trechos e palavras vizinhas, comparação entre recortes e posição relativa. |
| 1.07 | Remover o aviso de dimensão filtrada quando a escolha muda | Atendido | O aviso deriva dos eixos atuais e dos filtros com um único valor selecionado. |
| 1.08 | Executar e identificar o cruzamento escolhido | Atendido | O assistente envia cross_dimensions, o motor mantém a ordem e CrossTable usa o par registrado para os cabeçalhos. |
| 1.09 | Abrir a distribuição na primeira dimensão livre | Parcial | O padrão prioriza a dimensão 1 livre. Uma dimensão de visualização salva tem precedência mesmo quando está filtrada. |
| 1.10 | Dividir a série temporal por variável, em contagem ou percentual | Atendido | TimeBreakdown desenha uma linha por valor. O percentual usa os documentos de cada período. |
| 1.11 | Matriz com totais, percentual do total e da linha | Atendido | Cada célula mostra contagem e percentual da linha. A coluna final informa o percentual do total de atribuições. O rodapé soma as colunas. |
| 1.12 | Evitar que 01/11 entre no recorte encerrado em 31/10 | Atendido | A agregação usa o dia local de São Paulo. A suíte verifica limites de dia e datas inclusivas. O resultado histórico mostrado no PDF não foi refeito. |
| 1.13 | Exibir Camada 1 no recorte da execução | Atendido | CorpusSummary dá uma linha própria à Camada 1. |
| 1.14 | Limitar as palavras ignoradas padrão | Atendido | A lista contém palavras funcionais e os marcadores user, url, pq, vc e vcs. |

Componentes conferidos: [wizard-fields](../frontend/components/wizard-fields.tsx), [shared](../frontend/components/shared.tsx), [analysis-wizard](../frontend/components/analysis-wizard.tsx), [result-charts](../frontend/components/result-charts.tsx), [research-panels](../frontend/components/research-panels.tsx), [corpus-summary](../frontend/components/corpus-summary.tsx).

## Página 2

| Item | Pedido | Parecer | Evidência ou diferença |
|---|---|---|---|
| 2.01 | Amostra aleatória maior, atualização e Ver mais | Atendido | A rota de sugestões usa amostra de até 2.000 documentos. O assistente mostra o tamanho, consulta novamente após alterar a lista e amplia as sugestões. |
| 2.02 | Sugestões clicáveis, Adicionar todas e frequência opcional | Atendido | O assistente oferece as três ações. |
| 2.03 | Um único campo para palavra e lista | Atendido | O mesmo campo aceita digitação e colagem com separadores. |
| 2.04 | Ignorar pela nuvem ou pelas barras e recalcular | Atendido | Os dois gráficos têm ação de seleção. O botão cria outra análise com o corpus preservado e a lista atualizada. Depende de snapshot. |
| 2.05 | Ordenar relações por PMI, traduzir colunas e explicar métricas | Atendido | NetworkChart ordena a tabela pelo critério escolhido, nomeia as colunas Palavra 1 e Palavra 2 e explica frequência e PMI. |
| 2.06 | Explicar Somente vizinhos | Atendido | O controle informa que mostra palavras ligadas diretamente ao termo selecionado. |
| 2.07 | Nome lexical curto | Atendido | O nome sugerido usa método, classificação e quantidade de categorias quando há mais de uma. |
| 2.08 | Categorias em português no recorte | Atendido | As categorias citadas usam researchLabel na revisão e no resumo. Valores particulares de CSV podem conservar o texto de origem. |
| 2.09 | Datas em dd/mm/aaaa | Parcial | Filtros e resumo usam formato brasileiro. A lista de grupos de referência ainda interpola datas ISO diretamente. |
| 2.10 | Explicar classificação automática e taxa de erro | Parcial | A revisão informa a origem e declara a taxa indisponível. Não há taxa validada específica apresentada. A probabilidade individual não permite estimá-la. |
| 2.11 | Explicar quando usar LDA e BERTopic | Atendido | O assistente distingue coocorrência de palavras e semelhança de significado. |
| 2.12 | Três modos de agrupar palavras e normalizar as ignoradas | Atendido | O assistente oferece os modos e o motor aplica a normalização aos tokens e às palavras ignoradas. |
| 2.13 | Contagem automática de documentos | Atendido | A prévia atualiza após a mudança. O teste de respostas fora de ordem verificou que prevalece a última seleção. |
| 2.14 | Explicar as palavras ignoradas no BERTopic | Atendido | O assistente explica que os embeddings usam os originais e a lista afeta a representação dos temas. |
| 2.15 | Nomear tópicos, numerar a partir de 1 e usar nomes nos gráficos | Atendido | A interface usa a interpretação registrada mais recente ou o número visual. Preserva o ID interno e o grupo sem tópico. |
| 2.16 | Mostrar e explicar os pesos das palavras | Atendido | A aba Tópicos mostra medidores relativos ao máximo daquele tópico com explicação. |
| 2.17 | Cruzar tópico por plataforma, categoria e dia | Atendido | O motor produz topic_crossings e o resultado mostra uma tabela por dimensão disponível. |
| 2.18 | Encurtar o título da modelagem e traduzir categorias | Atendido | O mesmo gerador de nomes curtos serve à modelagem. |
| 2.19 | Diferenciar Tópicos e Validação | Atendido | Uma aba explora palavras e pesos. A outra registra a leitura humana. O teste de navegador confirma que os exemplos continuam acessíveis. |
| 2.20 | Exemplos por probabilidade de ódio | Atendido | A consulta de textos do tópico pede score_desc. A pontuação de associação ao tópico é um campo separado. |
| 2.21 | Ver mais comentários | Atendido | A ação funcional é Próxima, com paginação independente do corpus. O teste navega até a segunda página. |

Componentes conferidos: [analysis-wizard](../frontend/components/analysis-wizard.tsx), [network-chart](../frontend/components/network-chart.tsx), [result-charts](../frontend/components/result-charts.tsx), [analysis-results](../frontend/components/analysis-results.tsx), [topic-review](../frontend/components/topic-review.tsx).

## Página 3

| Item | Pedido | Parecer | Evidência ou diferença |
|---|---|---|---|
| 3.01 | Ajustar parâmetros e executar de novo | Atendido | Reconfigurar restaura os parâmetros. O teste confirma o uso do corpus preservado e o assistente permite mudar o algoritmo. |
| 3.02 | Concordância no recorte integral | Atendido | O motor percorre os lotes completos. O teste ultrapassa os tetos anteriores e verifica correspondências tardias. A execução antiga de 500 documentos continua histórica. |
| 3.03 | Total de ocorrências e quantidade exibida | Atendido | O motor separa o total da lista de exemplos. O painel indexado mostra faixa e total da seleção. |
| 3.04 | Colocações com associação, excluindo alvo e marcadores | Atendido | O motor calcula frequência e logDice por documentos e exclui as palavras do alvo e marcadores técnicos. |
| 3.05 | Vários alvos, expressão, caixa e plural | Atendido | O assistente aceita separadores e a busca normaliza caixa, preserva posições e oferece variações de plural. |
| 3.06 | Concordância em tabela de contexto | Atendido | A coluna esquerda é alinhada à direita, a ocorrência vai ao centro e o contexto seguinte tem sua própria célula. |
| 3.07 | Plataforma e data em colunas próprias | Atendido | As duas colunas existem na tabela de ocorrências. |
| 3.08 | Separar as linhas e paginar | Atendido | Há uma linha por ocorrência e navegação de 20 em 20. A opção de máximo de exemplos do assistente não altera esse tamanho de página. |
| 3.09 | Ordenar por plataforma, data e vizinhos e filtrar plataforma | Atendido | A API aplica filtro e ordenação antes de paginar. O teste do índice cobre esse comportamento. Execuções antigas oferecem os exemplos preservados. |
| 3.10 | Dois painéis para concordância e colocações | Atendido | ResultCharts cria cartões distintos para ocorrências e associações. |
| 3.11 | Explicação de leitura em cada painel | Atendido | O primeiro explica a janela por ocorrência. O segundo distingue frequência e logDice. |
| 3.12 | Traduzir o nome do método de concordância | Atendido | O catálogo e o assistente usam Concordância e colocações. Títulos antigos salvos conservam o texto original. |
| 3.13 | Traduzir alvo, máximo e janela de contexto | Parcial | A janela e o alvo estão traduzidos. A revisão chama max_examples de “Exemplos por página”, mas o painel indexado fixa 20 e o motor usa o parâmetro para a amostra armazenada. |
| 3.14 | Separador de milhar e duração | Atendido | A contagem usa formatNumber. A API calcula a duração com os horários registrados. Execuções sem horários suficientes mostram um traço. |
| 3.15 | Recolher lista de ignoradas e explicar seu alcance | Atendido | A lista fica em um controle expansível e o texto informa que só afeta colocações. |
| 3.16 | Ações no topo do resultado | Atendido | Fazer outra análise com este recorte e Finalizar estudo aparecem em execuções concluídas com snapshot. |
| 3.17 | Ocultar nomes de usuário em toda a plataforma | Parcial | A lista atual apresenta ID e o teste de textos cobre a ocultação do autor. A cobertura de todas as bases, IDs de origem, exportações antigas e texto livre não foi demonstrada. |
| 3.18 | Exibir trecho, ID e plataforma na lista | Atendido | O seletor renderiza esses campos e não insere um campo de nome de usuário. |
| 3.19 | Substituir menu longo por resultados, Selecionar e paginação | Atendido | O componente de posicionamento lista resultados, com ação individual e consulta paginada. |

Componentes conferidos: [analysis-results](../frontend/components/analysis-results.tsx), [research-panels](../frontend/components/research-panels.tsx), [result-charts](../frontend/components/result-charts.tsx), [analysis-wizard](../frontend/components/analysis-wizard.tsx), [corpus-summary](../frontend/components/corpus-summary.tsx), [scaling-parameters](../frontend/components/scaling-parameters.tsx).

## Página 4

A captura mostra o menu suspenso com identificadores e nomes de usuários. A comparação foi feita com o seletor de unidades atual. A imagem identifica a superfície de exposição, sem certificar anonimato nos demais fluxos.

| Item | Pedido | Parecer | Evidência ou diferença |
|---|---|---|---|
| 4.01 | Busca filtra e avisa se nenhum resultado | Atendido | O componente envia search à rota de unidades e apresenta estado vazio. Ao digitar, volta à página 1. |
| 4.02 | Explicar texto individual e grupo por filtros | Atendido | Os controles separam unidades individuais e grupos por palavra, plataforma, categoria e data. |
| 4.03 | Explicar a escala e suas referências | Atendido | A orientação de Wordscores exemplifica −1 e +1 e explica posições conhecidas. O Wordfish permite orientar os polos. |
| 4.04 | Corrigir a falha de Wordscores e Wordfish no caso relatado | Sem comprovação | Testes técnicos cobrem os métodos. A execução do PDF, com 30.090 documentos e suas referências originais, não foi reproduzida nesta conferência. A causa daquela falha continua sem confirmação. |
| 4.05 | Ocultar usuário em qualquer lista, rótulo ou registro | Parcial | Repetição da p. 3. Os controles atuais reduzem a exposição. Falta cobertura integral de dados históricos e exportações. |
| 4.06 | Mostrar trecho, ID e plataforma sem autor | Atendido | Repetição da p. 3. A lista de resultados da busca renderiza esses campos. |
| 4.07 | Resultados paginados com Selecionar | Atendido | Repetição da p. 3. O cliente solicita 20 unidades por página. |
| 4.08 | Buscar unidades e mostrar estado vazio | Atendido | Repetição do primeiro item desta página. O componente cancela a aplicação de resposta obsoleta. |
| 4.09 | Wordfish sem extremos obrigatórios e com inversão | Atendido | O texto orienta que os polos são opcionais. O resultado tem Inverter escala na visualização. |
| 4.10 | Contagem e sobreposição por grupo | Atendido | O assistente consulta o endpoint de grupos e mostra documentos e interseção para cada grupo adicionado. |
| 4.11 | Revisão em frases legíveis e traduzidas | Parcial | Os títulos de parâmetros foram traduzidos. readable ainda serializa objetos como pares chave/valor e junta orientações por vírgulas. As chaves internas podem aparecer. |
| 4.12 | Alertar sobre unidades curtas e poucas referências | Parcial | O aviso de comprimento considera as referências individuais selecionadas em Wordscores. Não abrange todos os textos dos grupos nem o conjunto Wordfish. |
| 4.13 | Nomear os lados negativo e positivo | Atendido | O seletor de polos e o resumo usam os dois rótulos solicitados. |

Componentes conferidos: [scaling-parameters](../frontend/components/scaling-parameters.tsx), [corpus-summary](../frontend/components/corpus-summary.tsx), [analysis-results](../frontend/components/analysis-results.tsx), [result-charts](../frontend/components/result-charts.tsx).

## Página 5

A captura documenta um Wordscores com falha em 30.090 documentos, duração de 5,3 segundos e aviso genérico. Ela não contém o diagnóstico do processo.

| Item | Pedido | Parecer | Evidência ou diferença |
|---|---|---|---|
| 5.01 | Explicar a causa da falha e usar cor de erro | Parcial | O alerta específico exibiu “Os grupos se sobrepõem.” na versão local com resposta controlada. O worker reconhece erros de parâmetros, mas conserva mensagem genérica para exceções desconhecidas. A causa da captura segue sem confirmação. |
| 5.02 | Aceitar Enter no campo de termos | Atendido | O campo preserva as quebras enquanto o usuário digita. O teste de navegador verificou o resultado. |
| 5.03 | Aceitar vírgula, ponto e vírgula e colagem em lote com contagem | Atendido | O parser reconhece os separadores, deduplica e informa quantos termos reconheceu. |
| 5.04 | Explicar palavra inteira, caixa e acentos e considerar curinga | Atendido | A entrada explica os três critérios. O motor aceita asterisco final para prefixo e registra a regra nas notas. |
| 5.05 | Vários dicionários na mesma análise | Atendido | O assistente aceita listas nomeadas. O motor devolve resultados separados e a tela cria um cartão para cada uma. |

Componentes conferidos: [wizard-fields](../frontend/components/wizard-fields.tsx), [analysis-results](../frontend/components/analysis-results.tsx), [result-charts](../frontend/components/result-charts.tsx).

## Página 6

| Item | Pedido | Parecer | Evidência ou diferença |
|---|---|---|---|
| 6.01 | Uma categoria por grupo e aviso de sobreposição | Atendido | O motor atribui o texto a cada categoria e registra a nota quando há sobreposição. Há teste específico. |
| 6.02 | Distinguir ocorrências e documentos e explicar as contagens | Atendido | Há métricas separadas para repetições e textos com o termo. O teste cobre repetição no mesmo texto. Os números históricos 1.991 e 2.611 não foram recalculados neste recorte. |
| 6.03 | Percentual de textos do grupo com o termo | Atendido | A tabela divide documentos com ocorrência pelo total daquele grupo, inclusive quando o agrupamento é por plataforma. |
| 6.04 | Contribuição de cada termo no grupo | Atendido | A tabela contém uma linha por termo e grupo com suas contagens. |
| 6.05 | Explicar o que o dicionário mede | Atendido | A frase antes da tabela explica a contagem e a proporção por grupo. |
| 6.06 | Explicar zero ocorrências e sugerir revisão | Atendido | No navegador, o caso zero mostrou o aviso para conferir grafia e separadores. |
| 6.07 | Exibir resultado de um único termo | Atendido | Na versão local a resposta controlada de um termo com ocorrência desenhou uma barra. Os cartões vazios antigos deram lugar ao gráfico do dicionário. |

Componentes conferidos: [result-charts](../frontend/components/result-charts.tsx), [wizard-fields](../frontend/components/wizard-fields.tsx).

## Página 7

A captura mostra dois painéis vazios de termos, seguidos de um gráfico por dimensão. Na versão local, o dicionário de controle com um termo presente exibiu uma barra e a legenda “Termos pesquisados: 1 · Com ocorrência: 1”. Com zero ocorrências, o aviso recomendou revisar grafia e separadores. Em ambos, não houve rolagem horizontal da página a 390 px. Esses casos verificam a estrutura da tela. Os números históricos por plataforma não foram recalculados.


Componentes conferidos: [result-charts](../frontend/components/result-charts.tsx).

## Página 8

| Item | Pedido | Parecer | Evidência ou diferença |
|---|---|---|---|
| 8.01 | Termos pesquisados e quantos ocorreram | Atendido | No navegador os casos testados mostraram um pesquisado, com um ou zero encontrados. |
| 8.02 | Separar resumo, gráfico e tabela recolhida | Atendido | O painel tem legenda, gráfico e detalhes fechados por padrão, sem concatenar os números das plataformas. |
| 8.03 | Evitar formato de código e rótulos cortados | Parcial | A tabela é estruturada e o teste móvel de um termo não teve rolagem horizontal de página. O eixo reserva 150 px. A legibilidade de termos extensos em todas as larguras continua sem comprovação. |
| 8.04 | Traduzir dictionary, layer2, platform e categorias | Parcial | Método e cabeçalhos usam tradução. Nos valores de parâmetros, readable aplica researchLabel, que não traduz os códigos layer2 e platform. |
| 8.05 | Corrigir a ajuda lateral para adicionar vários termos | Atendido | O campo de dicionário tem ajuda própria que explica a contagem no recorte e nos grupos. |
| 8.06 | Corrigir limite exibido e plurais | Parcial | O dicionário já evita “Até 45 de 1” e informa “1 termo reconhecido”. O gráfico lexical genérico ainda pode exibir “1 de 1 termos”. |
| 8.07 | Usar datas locais e título curto sem deslocar ações | Parcial | Os novos nomes são curtos e as datas do recorte estão traduzidas. Há datas ISO em grupos e títulos históricos podem continuar extensos. |
| 8.08 | Plataforma e camadas com múltipla escolha e sem ABSTAIN na Camada 3 | Atendido | Reiteração da p. 1. A restrição aplica-se às opções da Camada 3. |
| 8.09 | Trocar Reproduzir por Reconfigurar e permitir ajustes | Atendido | O teste de navegador restaura os parâmetros e mantém o corpus da análise de origem quando aplicável. |
| 8.10 | Resultados LDA em tabela | Atendido | A tabela inclui tópico, documentos, percentual dos elegíveis e palavras associadas. |
| 8.11 | Remover teto fixo da comparação de recortes | Atendido | O worker lê os dois recortes, preserva snapshots e o teste verifica a última linha. Limites operacionais de tempo e memória continuam aplicáveis. |

Componentes conferidos: [result-charts](../frontend/components/result-charts.tsx), [corpus-summary](../frontend/components/corpus-summary.tsx), [analysis-wizard](../frontend/components/analysis-wizard.tsx), [analysis-results](../frontend/components/analysis-results.tsx).

## Evidência de cálculo e testes

- [backend/app/analyses/streaming.py](../backend/app/analyses/streaming.py)
- [backend/app/analyses/topics.py](../backend/app/analyses/topics.py)
- [backend/app/analyses/text.py](../backend/app/analyses/text.py)
- [backend/app/analyses/concordance.py](../backend/app/analyses/concordance.py)
- [backend/app/analyses/dictionary.py](../backend/app/analyses/dictionary.py)
- [backend/app/analyses/contrast.py](../backend/app/analyses/contrast.py)
- [backend/app/jobs/tasks.py](../backend/app/jobs/tasks.py)
- [backend/app/datasets/routes.py](../backend/app/datasets/routes.py)
- [backend/tests/test_integral_methods.py](../backend/tests/test_integral_methods.py)
- [frontend/tests/platform.spec.ts](../frontend/tests/platform.spec.ts)
- [frontend/tests/results-export.spec.ts](../frontend/tests/results-export.spec.ts)
