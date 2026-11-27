# Comparação com a proposta da plataforma

Verificação em 15/10/2026 do texto enviado pelo usuário, do código e do schema real. O pedido anterior de ocultar sentimento e entidades continua vigente. Durante esta revisão, o usuário esclareceu que ainda criará as Camadas 3 e 4 e pediu para desconsiderá-las nesta entrega. Não se declara conformidade integral com o documento original: as exceções e dependências são explícitas abaixo.

| Requisito | Estado após esta revisão | Evidência ou dependência |
| --- | --- | --- |
| Login restrito e autorização institucional | Implementado | Pesquisador precisa de referências das duas autorizações registradas por administrador; autenticação e worker verificam vigência. Revogação encerra sessões. Administração mantém acesso operacional. |
| Link da norma de uso | Implementado, conteúdo pendente | Administrador informa URL em Sistema; login e documentação mostram o link. URL oficial ainda não fornecida. Nenhuma aprovação anterior foi inventada. |
| Plataforma, período, palavra-chave e categoria | Implementado | Filtros reais, preview paginado, Camada 2 com seleção múltipla OU, todos os métodos usam o mesmo recorte. |
| Coleta específica | Dependente da fonte | Adapter suporta `collection`, mas a fonte ativa não tem identificador de coleta confirmado. `collected_at` e plataforma não foram usados como substitutos. |
| Stopwords editáveis e registradas | Implementado | Lista inicial portuguesa, adicionar/remover/restaurar; persistida em parâmetros e proveniência. Teste de interface confirma envio da lista editada. |
| Camadas 1 e 2 | Implementado | Classificações armazenadas em `analise_bert_full`, LEFT JOIN único com `analise_bert_fonte`. Sem reclassificar. |
| Camada 3 N1–N5 | Adiada pelo usuário | Usuário ainda criará a fonte oficial. Resultados atuais com `toxicity_label` não foram convertidos para N1–N5, nem revisão humana usada como inferência geral. Suporte genérico do adapter preservado. |
| Camada 4 NLI | Adiada pelo usuário | Usuário ainda criará os dados pretendidos. Execuções existentes não foram escolhidas automaticamente; suporte genérico do adapter preservado. |
| Texto bruto sem filtro de camada | Implementado | Sem filtros de classificação, o recorte usa `text_raw`, mantendo documentos não classificados pelo LEFT JOIN. |
| Contagens, séries e cruzamentos | Implementado | Cruzamentos visíveis em tabela; selecionar Camada 2 nos dois eixos conta presença simultânea de categorias. Teste verifica multirrótulos sem duplicação do mesmo rótulo. |
| Nuvem e similitude | Implementado | Frequência e grafo de coocorrências por janela; stopwords e parâmetros registrados. |
| LDA | Implementado | Execução scikit-learn, tópicos, palavras/pesos, atribuições reais. |
| BERTopic | Engine implementada; ativação pendente | Requer dependências NLP e modelo/revisão de embeddings escolhidos pelo pesquisador; nenhum modelo foi presumido. |
| Validação qualitativa dos tópicos | Implementado e ampliado | Termos em tabela, textos reais paginados por tópico, nome/interpretação com autoria/data; textos de tópicos e corpus em estados separados. |
| Wordscores/Wordfish sem código | Implementado e corrigido | Busca de unidades do recorte, seleção visual, posições numéricas e orientação; não exige JSON nem IDs digitados. Runtime R instalado. |
| Escalonamento de atores | Implementado com limite de identidade | Novas análises distinguem plataforma e nome armazenado. Homônimos/variantes permanecem limitação explícita. Referências antigas preservam o contrato anterior. |
| Sentimento e entidades | Ocultos por pedido do usuário | Interfaces de provider permanecem no backend, sem modelo/revisão configurados. Não reativados nesta revisão. |
| Rede social e centralidade | Implementado para respostas/comentários observáveis | Relação autor→autor do pai; tabela de grau de entrada, saída e ponderado; cobertura/exclusões. Não há vínculo individual de compartilhamento/menção confirmado na fonte; contadores de compartilhamentos não identificam destinatários. |

## Validação

- 22 testes backend passaram, incluindo autorização/revogação, segurança de URL, seleção de unidades, isolamento de plataformas e cruzamentos multirrótulo.
- Oito testes de interface passaram, incluindo referências Wordscores sem JSON, orientação Wordfish, stopwords, seleção múltipla de categorias e paginação dos textos por tópico sem misturar o corpus geral.
- TypeScript e build de produção passaram; migração aplicada e backend saudável.
- Banco científico consultado exclusivamente em leitura. Migração `0003` cria somente tabelas de autorização/norma no banco da aplicação.
- Navegação no site em produção local verificada com dados reais: recorte Facebook, referências Wordscores selecionadas sem código, formulário institucional e configuração da norma. Nenhuma nova análise nem autorização institucional foi submetida por esse teste; a sessão técnica temporária foi removida.

## Para completar a proposta

1. Informar a URL oficial da norma e registrar autorizações reais dos pesquisadores em Usuários.
2. Confirmar o identificador de coleta e a associação à fonte, se houver.
3. Em entrega futura, após criação pelo usuário, conectar as Camadas 3 e 4. Não são pendência desta implementação.
4. Definir modelo/revisão BERTopic e instalar as dependências opcionais para ativá-lo.

Essas dependências não alteram o funcionamento dos métodos já disponíveis. Não foram produzidos resultados científicos novos para preencher a proposta.
