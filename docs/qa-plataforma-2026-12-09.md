# QA da plataforma Radar

9 de dezembro de 2026 · versão local do commit `3f72e00`.

## Defeitos reproduzidos

| Prioridade | Reprodução | Esperado | Observado |
|---|---|---|---|
| Alta | Atribuir o mesmo nome aos tópicos internos 0 e 1. Na distribuição, abrir os textos da segunda linha, ligada ao tópico 1. | Consultar os documentos de 1. | A interface solicitou `/topics/0/documents`. A seleção em `result-charts.tsx` procura o nome exibido. Usar o ID do tópico também quando os nomes coincidem. |
| Média | Salvar uma visualização com Plataforma como dimensão. Abrir a distribuição com Plataforma filtrada e Camada 2 livre como primeira dimensão do cruzamento. | Abrir na Camada 2. | A preferência salva faz o gráfico abrir na Plataforma filtrada. Considerar o filtro atual ao restaurar a dimensão. |
| Validação técnica | Executar `python -m tests.verify_fresh_migration` em um banco descartável. | Aprovar a atualização até a revisão atual do Alembic. | O script espera literalmente 0005. Um segundo teste em banco novo confirmou a revisão 0006 e a existência da tabela de concordâncias. Atualizar o verificador para consultar o head e manter a asserção sobre a estrutura. |

Os dois defeitos de interface foram reproduzidos em Chromium a 390 × 844 no frontend servido em localhost:3000, com respostas de API controladas. O defeito de seleção de tópico pode comprometer a interpretação dos exemplos por pesquisadores.

## Cobertura executada

| Área | Evidência |
|---|---|
| Backend | 63 testes pytest aprovados em 14,16 s. Um aviso de depreciação do cliente HTTP de testes. |
| Navegador | 34 testes Playwright aprovados em 35,7 s, com respostas controladas. Incluem navegação móvel, acessibilidade automatizada, seleção, paginação, anotações e exportações Markdown, CSV, JSON, ZIP, SVG e PNG. |
| PostgreSQL e Celery | Fluxo com 20 documentos da fonte real. A reprodução preservou o hash e as contagens. A rede executou no worker. Projeto, anotação e estado por conta passaram. |
| Eleições | O catálogo expôs a base e o filtro eleitoral retornou 2.544.482 documentos. Entre 06 e 11/10, o total agregado foi 258.758. O verificador de janela amostrou 20 probabilidades válidas. |
| Camada 2 | Em 50 registros de controle da fonte com a categoria racismo, o filtro exclusivo preservou 10 e excluiu os 40 multirrótulo. |
| CSV | A API recebeu 12.444.025 bytes em banco descartável. Importou 12.000 linhas com colunas mapeadas e a prévia retornou cinco linhas e o total correto. |
| Métodos | Wordscores e Wordfish produziram seis posições finitas cada em corpus sintético. BERTopic atribuiu resultado a 36 documentos em 25,76 s. |
| Volume | Agregação descritiva sintética de 100 mil documentos em 1,006 s e de 1 milhão em 7,896 s. A medição cobre o cálculo em lotes. |

## Limites

O teste de CSV cobre o backend até aproximadamente 11,9 MiB. O limite de 512 MiB e o percurso de um arquivo desse tamanho pelo navegador e proxy continuam sem medição. O teste de volume exclui leitura PostgreSQL, importação e captura do corpus. Os corpora sintéticos exercitam os métodos, mas a falha histórica de posicionamento em 30.090 documentos e a qualidade científica dos resultados continuam sem validação específica. A sessão de QA abrangeu Chromium e o ambiente local.

## Reteste de 10 de dezembro

Os gráficos passaram a selecionar tópicos por ID e a restaurar preferências apenas quando compatíveis com o recorte. O verificador de migração consulta a revisão atual e verifica o esquema de concordâncias. Passaram 66 testes de backend e 37 de navegador.

Os dois corpora preservados do incidente continham três unidades sem termos após a preparação. A nova execução exclui e contabiliza essas unidades e rejeita referências individuais sem vocabulário. Ao repetir o Wordscores com os parâmetros originais, os grupos apresentaram posições conflitantes para um mesmo documento. O modelo precisa de grupos sem essa contradição para estimar as posições.

O Wordfish chegou a 13,4 GiB de memória durante a tentativa de ajustar o recorte histórico. A nova verificação de capacidade bloqueou a matriz de 30.087 unidades por 32.785 termos antes de iniciar o ajuste. O teto do ajuste Wordfish é de 30 milhões de células. O método comunica como reduzir a matriz, preservando os parâmetros originais.
