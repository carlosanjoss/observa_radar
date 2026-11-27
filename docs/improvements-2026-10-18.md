# Melhorias de pesquisa e operação — 18/10/2026

## Implementação

- Corpus sem limite de quantidade de documentos por padrão. Processamento não descritivo recebe corpus reiterável em SQLite temporário, evitando cópias completas em JSON entre worker e subprocesso.
- Agregações descritivas, frequências lexicais e relações sociais usam disco. Resolução da hierarquia de autores ocorre em lotes. As contagens são exatas; não há amostragem nas análises.
- Worker executa um trabalho por vez e renova o processo após cada trabalho. Cancelamento mantém isolamento do cálculo; snapshots preservam a reprodução.
- Acompanhamento apresenta documentos processados por etapa, velocidade, tempo e pico de memória observado no subprocesso. Falhas de disco, memória e limite de tempo recebem mensagens específicas quando identificáveis.
- Novas análises BERTopic usam `chunk_mean`: trechos de tokens sem sobreposição, incluindo o final do texto, combinados por média ponderada pelo número de tokens. Embeddings são armazenados em memmap; textos curtos usam lotes. A opção `truncate` continua explícita e é preservada na reprodução de execuções antigas sem política registrada.
- Modelo: `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`, revisão `e8f8c211226b894fcb81acc59f3b34ba3efd5f42`. Janela: 128 tokens, 126 de conteúdo por trecho. A política é uma escolha metodológica registrada, não uma validação empírica de qualidade.
- Inspeção de tópicos: busca por termos, seleção de outliers, contagem de grupos pequenos e até 50 pares com sobreposição de termos para revisão humana. Não há fusão automática nem equivalência presumida entre IDs de execuções diferentes.
- Rede: filtros por plataforma e tipo de interação, vizinhança do perfil selecionado, identificação da origem da identidade e registro do recorte no SVG/PNG. Resultados antigos sem tipos por aresta não oferecem esse filtro. CSV/JSON continuam completos.
- Projetos e anotações: edição, etiquetas, busca e autorização por proprietário. Markdown, JSON e ZIP incluem anotações pessoais; conteúdo textual permanece escapado.
- Administração: workers, espaço livre, banco, snapshots, execuções e situação de backup. Backup diário do banco da aplicação com retenção de sete cópias, SHA-256 e restauração em banco temporário antes de considerar a cópia verificada. A fonte científica não é incluída nem modificada.

## Medições executadas

| Escopo técnico | Resultado |
|---|---|
| 100.000 registros reais da fonte, leitura e spool SQLite | 29,907 s |
| Exploração lexical desses registros | 14,881 s |
| Pico RSS do processo de benchmark | 161,9 MiB |
| Arquivo temporário desse corpus | 268.156.928 bytes |
| Agregação descritiva de 100.000 registros sintéticos | 0,479 s |
| Agregação descritiva de 1.000.000 de registros sintéticos | 4,554 s |
| Pico RSS no teste sintético | 41.156 KiB |
| BERTopic com 36 documentos sintéticos | 19,7 s; 36 atribuições; 12 documentos longos; 48 trechos |

Essas medições pertencem a esta máquina e execução. O benchmark real limita apenas a amostra técnica a 100 mil registros; a aplicação permanece sem corte. Não mede captura de snapshot, modelagem de milhões de documentos, concorrência ou qualidade científica. O teste de um milhão usa categorias sintéticas de baixa cardinalidade.

## Verificação e limites

- 39 testes de backend passaram, incluindo disco, tokens finais, pesos por trecho, arestas, edição privada e administração.
- 21 testes existentes da interface passaram; os dois testes novos de filtros da rede e edição/exportação de notas passaram separadamente.
- TypeScript e build de produção passaram. Migração `0005` foi testada do zero em banco descartável.
- Backup anterior à migração: `.backups/before-research-operations.dump`.
- Aplicação atualizada e saudável em `http://localhost:3000`. Verificação real de 20 documentos passou com reprodução idêntica do snapshot, rede no worker isolado, telemetria, projetos e notas; fixtures concluídas e sessão técnica removidas.
- Navegador real: histórico, comparação, consulta de textos, rede existente, PNG e Markdown passaram sem erros de JavaScript.
- Painel administrativo conferido no navegador: workers respondendo e mensagem de restauração verificada. Controles da rede revisados em desktop e celular, sem transbordamento horizontal da página.
- Primeiro backup automático restaurado com sucesso: `radar-app-20261019T002748Z.dump`, 511.363.718 bytes, oito análises na cópia restaurada; concluído às 21:28:23 de 18/10/2026, horário de São Paulo. SHA-256: `0a3794713dccb748625cb99870dc24bedae98af5f320e058161352feb82323a0`.
- Estruturas finais de resultados, matriz esparsa LDA, agrupamento UMAP/HDBSCAN e textos preparados pelo BERTopic ainda precisam de memória. Não há promessa de capacidade infinita por remover o corte de documentos.
- Limites de tempo existentes continuam: aviso Celery em 3.500 s, interrupção em 3.600 s; runtime R em 1.800 s. A interrupção abrupta pode exigir recuperação da execução pela interface.
- Backups no volume local não protegem contra perda da máquina inteira; cópia externa depende da definição de destino e política de armazenamento.
- Pesquisadores participantes ainda não definidos. Roteiro preparado em `usability-protocol.md`; nenhuma sessão ou resultado empírico foi inventado.

## Referências técnicas

- [Sentence Transformers — interface do modelo](https://www.sbert.net/docs/package_reference/sentence_transformer/model.html)
- [Hugging Face — Encoding e pós-processamento](https://huggingface.co/docs/tokenizers/python/latest/api/reference.html)
- [BERTopic — API](https://maartengr.github.io/BERTopic/api/bertopic.html)
