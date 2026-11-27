# Arquitetura Radar

```mermaid
flowchart TD
  Social[Plataformas sociais] --> Collect[Coletores existentes]
  Collect --> Normalize[Normalização existente]
  Normalize --> BERT[BERT / Radar / NLI existentes]
  BERT --> Source[(PostgreSQL científico)]
  Source -->|SELECT somente| Adapter[DatasetAdapter]
  Adapter --> API[FastAPI]
  API --> Corpus[Construtor de corpus lógico]
  Corpus --> Queue[Redis / Celery]
  Queue --> Worker[Workers]
  Worker --> Methods[Métodos analíticos]
  Methods --> Results[(Resultados / radar_app)]
  Results --> API
  API --> Next[Next.js]
  Next --> Researcher[Pesquisador]
  Researcher --> Validation[Interpretação humana com autoria]
  Validation --> API
  Admin[ADMIN] --> AdminAPI[API administrativa / RBAC]
  AdminAPI --> Operations[Usuários / Auditoria / Jobs / Datasets / Sistema]
  Operations --> App[(PostgreSQL da aplicação)]
  API --> App
```

## Fronteiras de dados

O PostgreSQL da aplicação é independente do banco científico. Migrations têm acesso apenas à conexão `APP_DATABASE_URL`. `SOURCE_DATABASE_URL` é usada para descoberta e leitura. O operador deve fornecer um usuário PostgreSQL da fonte sem privilégios de escrita. A proteção no servidor de banco é necessária além das restrições de consulta implementadas na API.

Um dataset é registrado com schema, tabela/view e mapeamento de colunas validadas. Não existe tabela científica obrigatória nem regra que renomeie categorias. As camadas são dimensões de filtragem. Não há caminho de treinamento, classificação BERT ou alteração NLI nesta arquitetura.

O corpus guarda dataset e filtros, não uma nova tabela contendo todos os dados. O preview é paginado. A contagem é obtida antes do processamento; o limite operacional impede a execução acidental acima da capacidade configurada. Análises textuais que exigem materialização do corpus demandam memória proporcional a esse limite, a ser dimensionada pelo operador.

## Segurança e administração

Sessões são cookies HTTP-only; o banco guarda hash do token da sessão. O backend verifica usuário ativo, role e autorização do dataset. Desativação de usuário preserva histórico e autoria. Usuários comuns não obtêm privilégio administrativo por navegar até uma URL.

O frontend encaminha `/api` para FastAPI pelo servidor Next, mantendo a mesma origem. No Compose, apenas o frontend é publicado na interface de loopback. Redis, PostgreSQL e API permanecem na rede Docker. Para acesso externo, configurar proxy TLS e cookies seguros.

## Execução e rastreabilidade

FastAPI persiste a solicitação e envia um job Celery ao Redis. O worker consulta a fonte com as mesmas regras do adapter e persiste resultado e metadados na aplicação. Falhas ficam visíveis como estado de execução, sem serem convertidas em resultados fictícios.

LDA é independente de BERTopic. Wordscores/Wordfish usam R e `quanteda.textmodels`. Sentimento e NER exigem providers configurados. As imagens Docker padrão não incluem as dependências pesadas opcionais; os argumentos de build explicitam a instalação.

Interpretações humanas são armazenadas separadamente dos resultados algorítmicos, com usuário e datas. Filtros, parâmetros, stopwords e identificação das versões permitem rastrear uma execução. Uma fonte mutável ainda pode mudar entre execuções: reproducibilidade exata exige snapshot/versionamento da fonte administrado externamente, sem cópia automática ou alterações nesta plataforma.
