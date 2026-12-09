# Estado verificado da implementação

## Base eleitoral disponível — 02/12/2026

`public.periodo_eleicoes_1_turno_bert` voltou à lista de bases como **Eleições 2026**. O cadastro mantém as 19 análises históricas vinculadas, preserva o mapeamento NLI existente e acrescenta a coluna `hate_probability`. A rotina de registro não arquiva mais a base em execuções futuras. A aplicação usa a tabela BERT já autorizada para leitura; nenhuma linha da fonte científica ou privilégio do banco foi alterado.

Novas análises nessa base recebem por padrão o período de publicação de 30/09 a 31/10/2026, interpretado no calendário de `America/Sao_Paulo`; o pesquisador pode alterá-lo. A tabela completa tem 2.568.638 linhas, incluindo publicações até 03/11 e 1.574 registros de inferência com status `empty`. A prévia autenticada retornou 2.544.482 documentos no período padrão. Esses números descrevem a tabela e o recorte, não a quantidade de textos de ódio.

Após a publicação local, passaram 55 testes de backend, 31 de interface, compilação de produção e a verificação autenticada de lista, metadados, resumo e prévia da nova base. Backend saudável, worker ativo e `/api/health` respondeu HTTP 200 em `localhost:3000`.

## Recorte eleitoral e probabilidade BERT — 25/11/2026

O período eleitoral informado pelo pesquisador foi registrado como `30/09/2026–31/10/2026` na configuração da fonte `analise_bert_fonte` e aparece como atalho no assistente. O recorte usa `published_at >= 2026-09-30` e `< 2026-11-01`: inclui os dois dias por inteiro e exclui publicações sem data. A fonte científica permanece inalterada. A consulta somente leitura encontrou 2.717.975 registros datados no intervalo; a contagem é da tabela fonte, antes de filtros adicionais e não representa uma taxa de ódio.

`hate_probability` vem da junção com `analise_bert_full` e é apresentada como probabilidade de ódio atribuída pelo modelo, por comentário, com ordenação. Vinte valores do período foram verificados na faixa 0–1. Essa probabilidade não é taxa de erro empírica: uma taxa de erro requer comparação com rótulos de referência revisados. A interface explicita essa diferença ao exibir pontuações, e novos resultados a registram nas notas de interpretação. O teste integrado confirmou a nota no resultado real processado pelo worker.

Nesta atualização passaram 54 testes de backend, 30 testes Playwright, TypeScript, build de produção e a verificação somente leitura do período. O atalho muda somente filtros de novas análises; estudos já preservados continuam com seu recorte original.

## Conferência do Word e regressão — 25/11/2026

As três imagens incorporadas em `Modificações plataforma análise Radar.docx` foram inspecionadas. A distribuição descritiva agora omite a dimensão Autor e `ABSTAIN`, oculta `(ausente)` por padrão e traduz os tipos de preconceito. Os cartões de texto apresentam o identificador em lugar do nome do autor, traduzem as classificações e, quando disponível no corpus preservado, mostram o índice previsto pelo modelo BERT com ordenação por índice crescente/decrescente ou aleatória estável. A fonte continua somente leitura; a pontuação vem da junção com `analise_bert_full` e só entra em novos snapshots.

Verificação desta entrega: 47 testes de backend, 27 testes Playwright, TypeScript, build de produção, integração com a fonte real e worker isolado, Wordfish, Wordscores e BERTopic em fixtures técnicas passaram. Agregação de 100 mil e 1 milhão de documentos sintéticos passou; esse benchmark não mede o tempo da consulta PostgreSQL nem todos os métodos nessa escala. `http://localhost:3000/` e `/api/health` responderam HTTP 200 após a atualização dos contêineres.

O painel lateral agora resume base, período, contagem da prévia, método e parâmetros, e explica o campo em foco. Wordscores aceita referências por grupos filtrados por plataforma, categoria, período e palavra; o worker registra os documentos por grupo e rejeita grupos vazios e posições conflitantes. O filtro de Camada 2 oferece uma opção para manter apenas textos sem outros tipos: em 50 textos reais com Racismo, 40 também tinham outros rótulos e foram excluídos ao ativá-la. A opção é explícita porque altera substancialmente o recorte. Após a mudança, passaram 53 testes de backend, 29 testes de interface, build, verificação integrada da fonte e da rede e consulta real do filtro estrito.

Pendências que não podem ser declaradas concluídas: a probabilidade do BERT não fornece uma taxa de erro validada para o classificador; esse valor não foi inventado. A qualidade científica do BERTopic e testes de usabilidade com pesquisadores também dependem de avaliação humana. Análises anteriores ao mapeamento da pontuação não passam a ter índice no snapshot histórico.

## Corte de documentos removido

Atendendo à solicitação posterior, todos os métodos agora usam `0 = sem limite de documentos`. A API permite corpus acima dos limites históricos de 100 mil/1 milhão, a leitura envia `LIMIT None` (sem cláusula de limite) e a reprodução não rejeita snapshots pela contagem. A tela Sistema exibe “Sem limite de documentos”. Isso não remove os limites físicos de memória/tempo nem os controles de cardinalidade dos algoritmos.

## Espaço de pesquisa — 18/10/2026

Implementados snapshots comprimidos com hash e reprodução do mesmo corpus, descritivas em lotes até 1 milhão de documentos, credencial dedicada de leitura, BERTopic com modelo e revisão fixados, progresso por etapas, cancelamento de cálculo isolado, recuperação de execuções sem heartbeat, rascunhos/preferências por conta, visualizações salvas, projetos privados, anotações, comparação percentual e pacote ZIP. Consulte `research-workspace.md` para comportamento, evidências e limites.

Migração `0004` aplicada ao banco da aplicação. Integração PostgreSQL/API/Celery validada com 20 registros e reprodução idêntica, sem escrita nos dados científicos. BERTopic executado em fixture técnica de 36 documentos. Participantes de usabilidade ainda não definidos; protocolo e ficha preparados. As seções datadas abaixo registram etapas históricas, e suas pendências já resolvidas são substituídas por esta entrega.

Verificação final: 32 testes backend e 21 testes de interface aprovados, TypeScript e build de produção aprovados. Fonte restrita, snapshot e reprodução, rede em worker isolado, projetos, anotações e sincronização verificados no PostgreSQL/Celery reais. API saudável e frontend atualizado em `http://localhost:3000`. Evidências: `research-live-verification.json`, `bertopic-runtime.json` e `research-workspace.md`.

## Fluxos completos de UX — 17/10/2026

Implementados busca global com filtros antes da paginação, seleção de duas análises para comparação, rascunho local por usuário, nomes sugeridos, formulário por blocos, recorte persistente nos resultados, exploração de gráficos para textos com interseção do recorte, busca na rede completa e painel de relações, prévia dos cinco formatos de exportação e preferências de leitura. Alternativas tabulares, foco e navegação por teclado reforçados. Consulte `ux-workflows.md` para escopo, funcionamento e limites. A limitação histórica de busca apenas por página foi removida.

Verificação concluída: 24 testes de backend e 17 testes de interface aprovados; TypeScript e build de produção aprovados. Frontend e API atualizados via Docker. Conferência real de histórico global, comparação, exploração de textos, resultado de rede e downloads PNG/Markdown passou sem erros de navegador e sem novas análises; sessão técnica removida ao final. O banco científico não foi alterado.

## Fluxos de uso — 16/10/2026

Início com indicadores compactos, análises recentes em destaque e descoberta de métodos por pergunta de pesquisa sob demanda. Histórico com busca por nome/método, filtro de status, contagem explícita por página e recuperação de busca vazia; layout em cartões no celular. Assistente com retorno direto às etapas, foco no título, ações persistentes, explicação dos bloqueios e revisão legível dos filtros. Treze testes de interface passaram, incluindo preservação do recorte ao editar a revisão e busca combinada com status. Busca e status filtram somente a página carregada.

## Refinamento visual — 16/10/2026

Interface revisada com navegação lateral compacta, menu móvel com fechamento por Escape, tipografia e contraste reforçados, dashboard centrado em análises e bases disponíveis, cartões de métodos reorganizados e formulários/resultados consistentes. Login atualizado. Os atalhos de método no dashboard agora selecionam o método no assistente. Doze testes de interface aprovados, incluindo navegação móvel e exportações; conferência visual realizada em desktop e celular.

## Visualização e exportação — 16/10/2026

Resultados reorganizados com gráficos ampliáveis, seleção de dimensão, barras legíveis, rede estática com destaque e filtros, tabelas pesquisáveis/paginadas e textos em cartões. O botão Exportar oferece Markdown, PNG, SVG, CSV e JSON; escopo e limites estão em `result-exports.md`. Onze testes de interface, TypeScript e build aprovados; os três testes de exportação foram repetidos após os ajustes finais. Nenhuma classificação científica foi modificada.

## Revisão da proposta em 15/10/2026

Veja `proposal-conformance.md` para a comparação requisito a requisito. Foram acrescentados registro e exigência das duas autorizações institucionais para pesquisadores, configuração do link oficial da norma, seletores sem código para Wordscores/Wordfish, filtro de autor utilizável, cruzamentos e centralidade visíveis, e paginação dos textos por tópico. Administradores mantêm acesso operacional. Não foram inventadas aprovações para contas existentes. Testes: 22 backend e sete de interface aprovados; checagem TypeScript aprovada.

O usuário pediu para desconsiderar Camadas 3 e 4 nesta entrega, pois ainda criará esses dados. Nenhuma conversão ou junção NLI foi ativada. Build de produção concluído, migração `0003` aplicada somente ao banco da aplicação e serviços atualizados.

Verificação final: oito testes de interface aprovados, incluindo paginação dos textos por tópico. Navegação real com o seletor Wordscores, fonte autorizada e formulários institucionais passou sem criar análises ou aprovações. A sessão técnica temporária foi removida.

## Operação local

- Frontend Next.js/TypeScript, API FastAPI, PostgreSQL `radar_app`, Redis e Celery implementados e iniciados com Docker.
- Conta Admin solicitada: `admin@admin.com.br`; link de definição de senha de uso único em arquivo local ignorado pelo Git. Não há senha padrão no código nem senha em texto puro persistida; o link expira em 30 minutos e pode ser renovado pelo provisionamento local.
- Login por cookie HttpOnly, RBAC no backend, permissão por dataset, desativação sem exclusão de histórico, revogação de sessões, troca e redefinição de senha com token de uso único.
- Interface de dashboard, wizard, histórico, resultados, validações, datasets, usuários, jobs, auditoria e estado dos serviços.
- Testes de API e testes de interface usam fixtures somente nos testes. Não foram populados resultados demonstrativos na aplicação.

## Fonte ativa verificada em 15/10/2026

O conjunto ativo usa `public.analise_bert_fonte`, com 3.819.031 documentos na consulta realizada. As classificações existentes vêm de `analise_bert_full` por LEFT JOIN único `original_id → analise_bert_fonte.id`, preservando documentos sem classificação e evitando duplicações. A fonte anterior foi retirada da seleção de novas análises, mantendo o histórico acessível.

Camada 2 permite selecionar um ou mais tipos: um documento entra quando possui qualquer tipo selecionado (OU). Sem seleção, todos os tipos são considerados. Sentimento e extração de entidades estão ocultos. Rede social está habilitada usando os autores do documento e do registro-pai; consulte `methodology.md` para identidade e exclusões.

Verificação técnica real com 1.000 documentos: 724 nós, 889 arestas agregadas e 982 interações; 18 documentos excluídos por referência-pai conflitante e 549 interações com pais fora do recorte. Nesta amostra, os 724 atores usaram nomes armazenados, sujeitos a homônimos. Execução `02c53fd4-f5f3-4886-9f8e-632c308da355`. Não é um resultado científico generalizável. Filtro com duas categorias, API, Celery e persistência foram verificados; 19 testes backend e 5 testes de interface passaram.

## Fonte anterior verificada em 14/10/2026 (histórico)

A conexão foi obtida do `.env` do `social_data_pipeline`, por solicitação do usuário, sem imprimir segredos. Foram descobertas 48 relações. O dataset `public.periodo_eleicoes_1_turno_bert` possui 408.227 registros na contagem realizada, plataformas facebook, instagram, reddit, tiktok, twitter e youtube e dez categorias multirrótulo observadas. Esses números são uma fotografia dessa consulta, não constantes da interface.

O mapeamento confirmado usa `bert_row_id`, `text_raw`, `text_normalized`, `published_at`, `platform`, `author`, `url`, `parent_external_id`, `binary_label` e `multilabel_labels`. Apenas Camadas 1 e 2 foram mapeadas nessa tabela. Não foi inventada hostilidade N1–N5 nem feita junção automática com resultados NLI que usam outra origem e granularidade.

A credencial existente possui privilégio de superusuário. Todas as conexões científicas da aplicação impõem transações somente leitura, mas isso não substitui uma credencial dedicada com SELECT apenas para uma implantação de produção. Nenhum papel, tabela, índice, classificação ou parâmetro científico da fonte foi alterado.

## Verificação com dados reais

Foi criada uma execução explicitamente nomeada “Verificação técnica de integração — 3 registros reais”, selecionando três IDs existentes e executando contagens descritivas. Login, metadados, contagem, preview, Celery, worker, resultados, documentos e exportação passaram. O identificador e a contagem constam em `live-verification.json`. É uma verificação técnica, não um experimento científico.

Em 15/10/2026, o runtime R foi instalado no Docker. Wordscores e Wordfish produziram seis posições finitas, cada um, em fixture artificial isolada de teste. A navegação real foi verificada no navegador: login do administrador, dashboard, filtro multirrótulo na fonte, preview, revisão de análise lexical e administração de usuários. Os testes automatizados de API/engines (14) e de interface com interceptações (4) passaram. O build Next.js e a checagem TypeScript passaram; `npm audit --omit=dev` não encontrou vulnerabilidades na consulta realizada.

Backend organizado em rotas de autenticação, datasets, análises, administração e pesquisador; frontend organizado em componentes de conta, administração, dataset, dashboard, wizard, resultados e gráficos. Não foram mantidos scripts temporários de alteração de código.

## Limites e pendências explícitas

- BERTopic configurado com MiniLM multilíngue e revisão fixada mediante autorização; a qualidade temática depende de validação científica. Sentimento e NER permanecem ocultos.
- A rede da fonte completa está disponível. A qualidade da identidade depende da presença de IDs nativos de autor; o uso alternativo de nomes pode unir homônimos ou separar variantes. Referências-pai conflitantes são descartadas e informadas.
- Camadas 3 e 4 são suportadas pelo adapter, mas seu mapeamento/junção no conjunto real exige definição científica. As views NLI foram identificadas, sem inferir equivalência automática com a tabela BERT.
- O limite padrão de documentos é indefinido. Memória, tempo de execução e espaço para os snapshots continuam condicionando o tamanho de cada análise.
- Novas execuções preservam o corpus e sua reprodução reutiliza o snapshot. Execuções antigas sem snapshot continuam dependentes da fonte atual.
- Cancelamento encerra o cálculo isolado ao próximo checkpoint; consultas correntes à fonte podem aguardar seu timeout. Recuperação exige dez minutos sem atualização.
- Redefinição é iniciada pelo administrador e o link é compartilhado por ele. Não existe envio de e-mail configurado.
- Visualizações de rede limitam nós/arestas por legibilidade e informam esse limite. A exportação mantém o resultado calculado.

## Pendência de participação humana

Definir os pesquisadores participantes e executar o protocolo de usabilidade. Nenhum resultado dessas sessões foi inventado. Homônimos sem ID nativo e a adequação científica do modelo também exigem avaliação humana.
