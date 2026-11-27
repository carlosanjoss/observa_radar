# Radar — Plataforma de Análise de Dados sobre Discurso Online

Aplicação no-code para selecionar corpus em dados já classificados, executar métodos analíticos, visualizar resultados e registrar interpretações humanas com autoria. A interface segue a referência visual fornecida: navegação lateral escura, superfície clara, etapas de nova análise e identidade violeta.

O pipeline científico BERT/NLI permanece externo e intacto. A plataforma lê seus resultados como dados de entrada. Não treina modelos de classificação nem modifica labels, thresholds ou categorias.

A fonte ativa é `public.analise_bert_fonte`; classificações e hierarquia existentes são associadas por `analise_bert_full.original_id → analise_bert_fonte.id`, sem duplicar documentos. Camada 2 aceita vários tipos simultaneamente (OU). A rede social liga autores de documentos aos autores dos registros-pai, com cobertura e exclusões explícitas. Sentimento e extração de entidades estão ocultos na interface.

A [comparação com a proposta](docs/proposal-conformance.md) distingue recursos implementados de dependências científicas. Pesquisadores precisam das duas autorizações institucionais registradas em **Usuários**, além da permissão no dataset. O link oficial da norma é configurado em **Sistema**. Nenhuma aprovação foi atribuída automaticamente; contas administrativas continuam disponíveis para essa gestão.

## Estado e pré-requisitos

O repositório foi iniciado sem código e posteriormente conectado à fonte do `social_data_pipeline`, conforme autorização do usuário. A integração real foi validada com três registros existentes; nenhuma tabela científica foi modificada. A instalação local possui o administrador solicitado e o dataset BERT mapeado com colunas reais. Veja o [estado verificado e limites](docs/implementation-status.md), a [inspeção inicial](docs/inspection.md) e a [arquitetura](docs/architecture.md).

Requisitos: Docker com Compose v2; para desenvolvimento local, Node 22, Python 3.12, PostgreSQL e Redis. Métodos de escalonamento também exigem R. Modelos NLP opcionais podem requerer download e memória significativa.

## Instalação com Docker

1. Copie `.env.example` para `.env`.
2. Preencha `APP_DB_PASSWORD` com senha aleatória nova usando caracteres seguros em URL. Preencha `SOURCE_DATABASE_URL` com uma credencial PostgreSQL **somente SELECT**, quando disponível. Nunca reutilize as credenciais do banco da aplicação na fonte científica.
3. Execute:

```sh
docker compose up -d --build
docker compose exec backend python -m app.bootstrap --email admin@instituicao.edu.br --name Administrador
```

O bootstrap solicita a senha pelo terminal. Não existe senha administrativa padrão. Abra `http://localhost:3000`. O serviço `migrate` inicializa somente o banco da aplicação antes da API e do worker.

Nesta instalação, a conta solicitada é `admin@admin.com.br`. O arquivo local `.admin-first-access.txt`, ignorado pelo Git, contém um link de uso único para definir sua senha, válido por 30 minutos. Para renovar esse link, execute `python scripts/provision_local.py --renew-invite` na raiz. O comando escreve somente no banco da aplicação. Senhas são persistidas apenas como hash Argon2.

Para instalar os métodos opcionais, altere `INSTALL_R=true` (Wordscores/Wordfish) e/ou `INSTALL_NLP=true` (BERTopic/providers Transformers) em `.env`, então execute novamente `docker compose up -d --build`. A instalação R compila pacotes e pode demorar. O build não escolhe modelos científicos nem baixa um modelo implícito.

Nesta instalação, BERTopic foi configurado e verificado com o modelo multilíngue e revisão em `docs/embedding-model.json`, mediante autorização do usuário. Consulte [espaço de pesquisa](docs/research-workspace.md) para snapshots, projetos, anotações, exportação ZIP e limites. Os pesos são preservados no volume `model_cache`.

## Variáveis de ambiente

| Variável | Finalidade |
| --- | --- |
| `APP_DB_PASSWORD` | Senha do PostgreSQL isolado usado pelo Compose |
| `APP_DATABASE_URL` | Conexão de escrita exclusiva da aplicação; Compose a define internamente |
| `SOURCE_DATABASE_URL` | PostgreSQL científico externo, credencial somente leitura |
| `REDIS_URL` | Broker/fila Celery; Compose a define internamente |
| `ALLOWED_ORIGIN` | Origem pública permitida |
| `COOKIE_SECURE` | Usar `true` em implantação HTTPS |
| `MAX_CORPUS_DOCUMENTS` | Corte opcional por documentos; padrão 0 = sem limite |
| `MAX_DESCRIPTIVE_DOCUMENTS` | Corte opcional das descritivas; padrão 0 = sem limite |
| `CORPUS_BATCH_SIZE` | Registros por lote preservado; padrão 2.000 |
| `APP_VERSION` | Identificação da versão da aplicação |
| `FRONTEND_PORT` | Porta local, padrão 3000 |
| `INSTALL_R`, `INSTALL_NLP` | Instalação explícita de engines opcionais no build |
| `BERTOPIC_EMBEDDING_MODEL`, `BERTOPIC_EMBEDDING_REVISION` | Modelo/revisão definidos pelo pesquisador |
| `SENTIMENT_PROVIDER`, `SENTIMENT_MODEL`, `SENTIMENT_REVISION` | Provider/modelo/revisão de sentimento |
| `NER_PROVIDER`, `NER_MODEL`, `NER_REVISION` | Provider/modelo/revisão de entidades |

Não commitar `.env`. O arquivo de exemplo não contém credenciais reais.

## Datasets, corpus e administração

Após login como ADMIN, descubra schemas/tabelas/views, registre um dataset com suas colunas reais e conceda acesso ao RESEARCHER. O DatasetAdapter valida identificadores contra a estrutura encontrada e mantém valores científicos sem renomeação. As opções de filtros devem vir da fonte, nunca da imagem de referência.

O pesquisador seleciona dataset e filtros, consulta contagem/preview paginado, escolhe um método, configura parâmetros/stopwords, revisa e executa. Jobs rodam no worker Celery e ficam no histórico. Resultados de tópicos permitem consultar textos e salvar rótulo/interpretação humana separadamente.

O ADMIN gerencia usuários ativos/inativos, permissões por dataset, análises, jobs e auditoria. O controle de acesso é aplicado no backend. Desativar alguém não apaga análises ou interpretações anteriores.

## Métodos

| Método | Engine/requisito |
| --- | --- |
| Descritiva | Contagens, séries e cruzamentos das dimensões disponíveis |
| Lexical | Frequências e rede de coocorrência com stopwords da execução |
| LDA | scikit-learn; configuração separada do BERTopic |
| BERTopic | Dependências opcionais e modelo/revisão explicitamente configurados |
| Wordscores | R/quanteda.textmodels; referências e posições explícitas |
| Wordfish | R/quanteda.textmodels; interpretação dos extremos pelo pesquisador |
| Sentimento (oculto) | Provider/modelo/revisão definidos posteriormente |
| Rede social | Hierarquia real documento → pai, resolvida entre autores |
| Entidades (oculto) | Provider/modelo/revisão definidos posteriormente |

BERTopic utiliza uma configuração inicial explícita e exige validação científica dos tópicos. Sentimento e NER permanecem ocultos e sem modelos definidos. Métodos sem requisitos não produzem resultados substitutos.

## Desenvolvimento e testes

```sh
cd backend
python -m venv .venv
# Ative o ambiente virtual conforme seu sistema.
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload
# Em outro terminal, no backend:
celery -A app.jobs.tasks.celery_app worker --loglevel=info
# No frontend:
npm ci
npm run dev
```

Defina as variáveis do ambiente local antes desses comandos. O Compose é o caminho recomendado no Windows para Celery e R. A configuração Next usa `BACKEND_URL`, padrão local `http://127.0.0.1:8000`; em Docker esse valor é definido no build.

```sh
cd backend
python -m pytest
cd ../frontend
npm run typecheck
npm run build
npm test
```

Testes com fixtures sintéticas verificam software; não constituem resultados empíricos. Na entrega de 18/10/2026 passaram 32 testes backend e 21 testes de interface, TypeScript e build de produção. A integração real verificou snapshot, reprodução, rede no worker, projetos, anotações e estado por conta. BERTopic passou com 36 documentos sintéticos; Wordscores e Wordfish já passaram no runtime R com fixture isolada. A validação científica e as sessões com pesquisadores permanecem necessárias.

Para verificar o runtime R sem persistir dados: `docker compose exec -T backend python tests/verify_scaling_runtime.py`. O script `frontend/scripts/verify-live.mjs` usa `RADAR_TEST_PASSWORD` no ambiente da sessão para verificar a interface real sem submeter uma análise. Não persista essa variável em arquivo. `scripts/smoke_live.py` solicita a senha sem exibi-la e cria uma execução descritiva explicitamente identificada como verificação técnica sobre três registros reais; não o execute se não desejar uma nova entrada no histórico.

## Operação e deploy

```sh
docker compose ps
docker compose logs --tail=100 backend worker
docker compose stop
```

Os volumes `app_database` e `queue_data` preservam estado. Não use exclusão de volumes para atualização. Faça backup do PostgreSQL da aplicação e teste restauração. Para publicação, configure domínio/proxy HTTPS, `COOKIE_SECURE=true`, origem correta, senhas próprias e dimensionamento dos workers. Redis e PostgreSQL não precisam ser expostos publicamente.

Versões de engines são registradas nas execuções. Dependências Python opcionais têm faixas compatíveis, e a instalação R usa o repositório CRAN: para uma implantação científica congelada, fixe a imagem construída por digest e preserve suas versões. Novas execuções capturam snapshots no banco da aplicação; inclua essas tabelas nos backups. Execuções históricas sem snapshot não podem recuperar retroativamente o estado da fonte.
