# Métodos, limites e rastreabilidade

O Radar usa as quatro camadas armazenadas como dados de entrada. Nenhum módulo desta plataforma treina, recalibra ou executa novamente o classificador BERT/NLI do pipeline. O acesso ao banco de origem é somente leitura. Categorias são preservadas como encontradas.

## Corpus e reprodução

Cada execução conserva dataset, tabela/schema, mapeamento, filtros, parâmetros, stopwords, modelo/revisão quando aplicável, versões das bibliotecas, versão da aplicação, autor e tempos. Um SHA-256 dos registros normalizados, na ordem recebida, permite detectar alterações do corpus. O corpus é selecionado logicamente, sem duplicar todos os textos. **Filtros e hash não congelam uma fonte mutável**: para reprodução exata, o operador deve disponibilizar uma versão imutável da origem. A execução rejeita corpora acima do limite operacional em vez de amostrar silenciosamente. O worker materializa até esse limite em memória; processamento de milhões de documentos requer dimensionamento ou uma extensão de streaming, não é uma capacidade afirmada desta versão.

## Preparação textual

Tokenização Unicode em minúsculas, somente letras, tokens com pelo menos dois caracteres. A lista portuguesa padrão é editável por execução; a lista exata consta na proveniência. Não há stemming, tradução ou alteração do texto original. LDA e exploração lexical usam esses tokens; BERTopic usa o texto original para embeddings e tokens preparados para representação c-TF-IDF.

## Descritiva e lexical

Descritiva calcula frequências observadas, séries por dia/mês/ano e tabelas de contingência. Campos multirrótulo contam cada rótulo distinto; cruzamentos geram combinações entre rótulos das dimensões, de modo que totais podem exceder o número de documentos. Valores ausentes ficam explícitos. Não há inferência causal.

Exploração lexical conta ocorrências e constrói um grafo não direcionado de coocorrências entre termos distintos. Cada posição é comparada aos próximos `window` tokens após preparação. A frequência mínima e o máximo de termos são aplicados ao vocabulário do grafo; tokens removidos por esses limites continuam ocupando suas posições na janela. O peso é número de pares de ocorrências, não número de documentos nem correlação.

## Tópicos

LDA usa contagens esparsas e scikit-learn com semente explícita. Pesos de termos são componentes normalizados. Cada documento recebe o tópico de probabilidade máxima; seu score é essa probabilidade, não uma avaliação externa da qualidade. Não se inventa coerência, acurácia ou validação.

BERTopic exige modelo **e revisão** de embeddings explicitamente configurados. Usa SentenceTransformers, UMAP com semente, HDBSCAN e c-TF-IDF. Outliers permanecem no tópico -1. Pesos BERTopic não são probabilidades LDA e não devem ser comparados diretamente. Dependências opcionais ausentes geram falha informada. Embeddings são uma análise nova e separada, sem executar os classificadores anteriores do Radar. Reprodutibilidade numérica também depende de hardware e versões.

Tópicos são resultados computacionais. Nome, interpretação e autoria humanas são persistidos separadamente. Documentos associados são identificados por IDs reais e consultados na origem autorizada.

## Escalonamento

Wordscores e Wordfish são executados por R/quanteda.textmodels, sem substituição por regressão ou embeddings. A unidade pode ser documento ou ator; para ator os tokens são agregados por identificador. Não é permitido agrupar ausências como um ator. Wordscores requer ao menos duas referências presentes com posições distintas; a previsão é linear não reescalonada. Wordfish requer duas unidades que definam a orientação, sem nomes políticos automáticos para extremos. O runtime opcional deve estar instalado; caso contrário o método permanece indisponível. Não há resultados científicos verificados para os dados do usuário até conectar e executar a fonte real.

O seletor visual consulta somente unidades do recorte autorizado. Novas execuções por autor usam `unit_identity=platform_author`: plataforma e nome armazenado formam a unidade, evitando agrupar nomes de plataformas diferentes. Nomes homônimos na mesma plataforma ainda podem ser agrupados; variantes podem separar a mesma pessoa. Análises anteriores mantêm o contrato de unidade registrado. Referências e orientação são persistidas; não há atribuição automática de posições pelo seletor.

## Sentimento, entidades e redes

Sentimento e NER possuem interfaces de provider e exigem provider, modelo e revisão configurados pelo operador. O adaptador Transformers proíbe código remoto e não trunca silenciosamente textos longos. Não há modelo oficial presumido, nem rótulos inventados. Entidades mantêm tipo, contagem e IDs de documentos. Essas inferências não sobrescrevem as quatro camadas.

Sentimento e extração de entidades estão ocultos na seleção de novas análises.

Na fonte `analise_bert_fonte`, a rede resolve cada documento e seu registro-pai usando `analise_bert_full.parent_id → analise_bert_fonte.id`. A ligação direcionada vai do autor do documento ao autor do pai. Pais fora do recorte são consultados somente como contexto e sua participação é contabilizada. Referências conflitantes, pais ausentes, ligações entre plataformas e autores ausentes são excluídos com contagens explícitas.

Identificadores nativos de autor são consultados em `posts` e `comments`, conferindo plataforma e ID externo do conteúdo. Quando ausentes, usa-se o nome armazenado, separado por plataforma; homônimos podem ser agrupados e nomes variantes podem separar uma mesma pessoa. A cobertura informa essa limitação. IDs de conteúdo nunca são usados como atores. O grafo agrega interações observadas e informa graus de entrada/saída e grau ponderado; não infere compartilhamentos, menções ou relações por coocorrências. Uma seleção sem interações válidas produz rede vazia com os motivos de exclusão.

## Jobs e limites operacionais

Celery mantém a análise fora do request HTTP. Transições são condicionais ao estado persistido: uma execução cancelada não recebe resultados concluídos posteriormente. Cancelamento em execução pode descartar o resultado sem interromper imediatamente a computação de bibliotecas nativas. Limites temporais do worker exigem acompanhamento operacional se o processo for encerrado abruptamente. Não há retry automático de análises científicas.
