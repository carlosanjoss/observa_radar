# Espaço de pesquisa — implementação de 18/10/2026

Atualização: por solicitação do usuário, o corte por quantidade de documentos foi removido de todos os métodos. `MAX_CORPUS_DOCUMENTS=0` e `MAX_DESCRIPTIVE_DOCUMENTS=0` significam sem limite; API, captura e reprodução não rejeitam nem truncam o corpus por contagem. Os limites de 100 mil/1 milhão mencionados no registro histórico abaixo foram substituídos. A capacidade física de memória, o tempo de execução e os limites de cardinalidade dos algoritmos continuam aplicáveis; ausência de corte não significa recursos computacionais ilimitados.

## Corpus e execução

Cada nova execução captura os registros selecionados em lotes comprimidos no banco da aplicação. A leitura da fonte usa transação `REPEATABLE READ`. O snapshot pronto registra quantidade e SHA-256 e não é regravado pela aplicação. A integridade é conferida ao percorrer o corpus. Reproduzir reutiliza esse mesmo snapshot; textos e tópicos consultam os registros preservados.

Execuções anteriores continuam disponíveis e são identificadas como consultas à fonte atual. Não é possível reconstruir retroativamente uma versão histórica que não foi preservada. A primeira reprodução de uma execução antiga captura o estado atual, conforme seus filtros registrados.

Descritivas aceitam até 1.000.000 documentos e agregam lotes de 2.000 registros, sem amostragem. Os demais métodos continuam limitados a 100.000 documentos por execução. Cardinalidade acima de 250.000 valores em uma dimensão ou cruzamento interrompe explicitamente a descritiva. Esses limites são operacionais, não uma promessa de desempenho para qualquer corpus.

O progresso informa etapas e heartbeat, sem estimar artificialmente tempo restante. Cancelamento impede a conclusão e encerra o grupo de processos de cálculo isolado ao próximo checkpoint; leitura da fonte pode aguardar a consulta corrente. Falhas/cancelamentos oferecem nova execução. Após dez minutos sem atualização, recuperação cancela a execução antiga e cria outra; snapshots completos são reutilizados. A execução original não é sobrescrita.

## Fonte e modelo

A instalação usa a credencial dedicada `radar_research_reader`, com SELECT nas relações necessárias. A verificação real confirmou ausência de privilégios de escrita avaliados, superusuário e criação de papéis/bancos. Nenhum documento ou classificação científica foi modificado. Houve criação de papel e grants administrativos autorizados.

BERTopic usa `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`, revisão `e8f8c211226b894fcb81acc59f3b34ba3efd5f42`, escolhido com autorização do usuário. Dependências CPU instaladas e cache compartilhado entre API e workers. A fixture técnica de 36 documentos gerou 36 atribuições em 55,6 s na primeira verificação; isso não mede qualidade temática nem tempo esperado em produção. O encoder limita entradas a 128 tokens; os termos dos tópicos usam o texto preparado completo. A configuração fica visível para revisão pelo pesquisador.

A rede prioriza IDs nativos, separa plataformas e mostra a quantidade de perfis identificados por nome e nomes compartilhados por IDs distintos. Ausência de IDs nativos não é corrigida por inferência: a confirmação de homônimos depende de evidência adicional na fonte.

## Conta, visualização e exportação

Rascunhos e preferências de leitura são sincronizados por conta, com cópia local para indisponibilidade da rede. Visualizações são salvas explicitamente por análise: dimensão, limite de itens e, na rede, número de nós, peso mínimo e perfil destacado. Escritas locais são serializadas; alterações concorrentes em dispositivos diferentes usam a última gravação, sem mesclagem colaborativa.

Projetos privados agrupam análises existentes. Anotações pessoais ficam vinculadas ao gráfico escolhido e separadas do resultado computacional. As permissões da análise e do dataset continuam aplicáveis. Administradores não recebem acesso automático às anotações pessoais de outra conta.

Comparação percentual usa como denominador o total de documentos de cada execução, inclusive documentos sem classificação. Multirrótulos podem somar mais de 100%. Tópicos de modelos diferentes não são alinhados automaticamente.

ZIP inclui Markdown, tabelas CSV completas do resultado, JSON completo com atribuições quando existentes, anotações da conta e imagens PNG/SVG dos gráficos montados na visão geral. O Markdown inclui links às tabelas e imagens. As imagens preservam limites visuais; o Markdown limita tabelas a 200 linhas. Textos brutos do corpus não entram no ZIP. O pacote é construído no navegador sem envio a serviço externo.

## Evidências e limites

- Integração real PostgreSQL/API/Celery: 20 registros, captura, consulta preservada e reprodução com mesmo hash e mesmas contagens; rede executada em processo isolado no worker; projetos, anotações e estado da conta também verificados. Fixtures concluídas e sessão temporária removidas; auditoria mantida.
- Benchmark sintético somente da agregação: 100.000 documentos em 0,543 s; 1.000.000 em 4,733 s; pico reportado de 39.656 KiB no processo. Exclui leitura PostgreSQL, compressão, captura e alta cardinalidade.
- Verificações de interface incluem integridade CRC do ZIP, PNG renderizável, dimensão salva restaurada e auditoria axe WCAG A/AA nas telas testadas. Testes automáticos não certificam acessibilidade completa.
- Resultado final: 32 testes backend e 21 testes de interface aprovados; TypeScript e build de produção aprovados; serviços locais atualizados e API saudável.
- Testes com pesquisadores reais: pendentes da indicação dos participantes. Roteiro e ficha vazia em `usability-protocol.md` e `usability-results.csv`.
- Camadas 3 e 4 permanecem desconsideradas conforme solicitação. Sentimento e entidades continuam ocultos.
- Backup anterior à migração em `.backups/before-research-workspace.dump`; volume `model_cache` preserva os pesos baixados. Backups e segredos locais não devem ser publicados.
