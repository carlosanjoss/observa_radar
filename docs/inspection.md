# Inspeção inicial — 14 de outubro de 2026

O diretório de trabalho estava vazio ao início da implementação. Não havia aplicação, migrations, configuração de banco ou estrutura científica existente neste checkout para reutilizar.

`SOURCE_DATABASE_URL` não foi fornecida. Assim, **nenhum banco científico foi conectado ou inspecionado**. Não há evidência disponível para afirmar schemas, tabelas, views, colunas, chaves, relacionamentos, índices, categorias, plataformas ou nomes de campos das quatro camadas.

Nenhum dado científico foi copiado e nenhuma tabela de origem foi modificada. Os números, plataformas e resultados da imagem de referência são exemplos visuais; não constituem dados para a aplicação.

## Inspeção que depende da conexão

O administrador deve configurar uma credencial PostgreSQL com permissão somente de leitura. A descoberta pela API consulta os catálogos do banco. O registro de um dataset exige mapear explicitamente colunas existentes aos conceitos da plataforma. Os mapeamentos devem ser revisados pelo responsável pelos dados antes da concessão de acesso a pesquisadores.

A inspeção do banco real e a validação de desempenho com milhões de documentos permanecem pendentes. Não há sugestão de alteração aplicada ao pipeline BERT/NLI ou aos seus parâmetros.

## Pendências metodológicas

**PENDÊNCIA METODOLÓGICA — REQUER DEFINIÇÃO DO PESQUISADOR:** modelo de embeddings do BERTopic, modelo/provider de sentimento, modelo/provider de entidades, parâmetros de cada execução e referências/posições do Wordscores. Esses valores não podem ser inferidos a partir da imagem de referência.

O pipeline de classificação existente é anterior e externo ao Radar analítico. O uso de embeddings explicitamente configurados no BERTopic não reexecuta a classificação BERT das quatro camadas.
# Atualização posterior à inspeção inicial

Em 14/10/2026 o usuário informou o projeto `social_data_pipeline` como fonte da conexão. A conexão foi localizada e validada em leitura apenas. Consulte `implementation-status.md` e `source-schema.json` para o estado atual; as observações de ausência de conexão abaixo descrevem somente o início do trabalho.
