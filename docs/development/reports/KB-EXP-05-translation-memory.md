# KB-EXP-05 — Memória de tradução e glossários

**Status:** PARCIAL
**Data:** 2026-12-03

## Implementação

- O cache exato já existente continua limitado por fonte, contexto, provider, modelo e versão do prompt. A versão do prompt avançou para `ollama-api-generate/prompt-v3-glossary`.
- Schema SQLite v6 adiciona glossário global ou vinculado ao SHA-256 da ROM, leitura, tradução preferida, aliases, nota e opção de exclusão futura de revisão. Índice único resolve conflitos por termo e escopo; apagar jogo remove seu glossário.
- Tauri oferece listagem, upsert, exclusão e importação transacional. Validação limita hashes e campos; importação aceita até 1.000 termos. UI apresenta prévia JSON, remove duplicatas do arquivo, exporta JSON e requer confirmação antes de atualizar conflitos existentes.
- Na análise de diálogo, a pessoa pode marcar uma opção separada para enviar ao Ollama local somente os termos correspondentes do glossário do jogo ativo. A seleção é limitada a 32 termos; a chave de cache inclui contexto serializado do glossário. Sem a opção, nenhum termo é anexado.
- O prompt identifica texto de jogo, contexto e glossário como dados não confiáveis.
- Glossário exporta JSON e CSV e aceita importação de ambos com prévia, limite de 1 MiB/1.000 entradas, deduplicação por escopo/termo e atualização transacional de conflitos ao confirmar. CSV usa cabeçalho fixo; aliases ficam em célula JSON. Campos exportados são escapados e valores que possam virar fórmula em planilha recebem prefixo neutralizador preservado pelo importador KotobaBoy.

## Evidência

- `cargo test -p kotobaboy-storage -p kotobaboy-translation-runtime --locked`: passou com 15 testes de storage e 10 de tradução; 2 testes live que exigem Ollama local foram ignorados.
- `npm run check`: passou após todas as alterações. Architecture check: 64 arquivos TypeScript; arquitetura 9/9; Angular 38/38; workspace Rust 68 passaram e 3 integrações locais foram ignoradas; format, lint, rustfmt e Clippy passaram.
- `npm run build`: passou com bundle Angular de produção e `cargo build -p kotobaboy-desktop --release --locked`. O Angular mantém aviso do orçamento de `emulator.page.scss` em 9,64 KiB/8 KiB.
- `npm run format` e `cargo fmt --all` foram executados antes da validação final.

## Retomada — intercâmbio CSV (2026-12-03)

Implementado em `apps/desktop/src/app/features/glossary/`: parser/serializer RFC 4180 com cabeçalho fixo (`gameSha256,sourceTerm,reading,preferredTranslation,aliasesJson,note,excludeFromReview`), suporte a aspas escapadas e quebras de linha em células, validação do pacote existente e round-trip de campos japoneses. Import continua em prévia e aplica via comando transacional já existente; export não inclui IDs de banco nem timestamps internos. Células começando com `=`, `+`, `-` ou `@` e apóstrofos iniciais são neutralizadas para planilhas e restauradas pelo importador KotobaBoy.

Testes adicionados para round-trip com vírgula, aspas, quebra de linha e japonês; neutralização de fórmula; aspas malformadas, texto após fechamento de aspas, cabeçalho incorreto, JSON de aliases inválido e limite de arquivo.

- `npm run check` — exit 0: doctor sem requisitos obrigatórios ausentes; arquitetura 173 TypeScript/9 regras; Prettier e ESLint passaram; Angular 153/153; rustfmt, Clippy e workspace Rust passaram (114 testes ativos; 3 integrações live opcionais ignoradas).
- `npm run build` — exit 0: Angular production e Tauri Release locked passaram. Aviso existente: `emulator.page.scss` 11,16 KiB para orçamento de 8 KiB. Chunk lazy glossary: 16,20 kB raw / 4,93 kB transfer.
- Não foi executado package/instalação, CI remoto ou QA visual/manualmente com planilha/janela Tauri. Nenhuma revisão de tradução remota ocorreu.

## Limitações e próximo trabalho

Ainda faltam estilos literal e explicativo, variantes e revisões humanas com rollback, busca aproximada somente como sugestão, blacklist conectada às métricas/revisão, comparação de providers e proteções para providers externos (rate limit/circuit breaker/custo). Não há provider remoto configurado: limites/circuit breaker/custo remoto não são aplicáveis até existir provider externo aprovado. A UI ainda não foi inspecionada visualmente; QA de usuário permanece para o fim do conjunto de fases.

Não há comparação de providers externos implementada nem chaves/API remotas. Ollama é local em `127.0.0.1`.

## Recuperação

A migração de schema é aditiva e transacional. Os dados anteriores em schema v5 são preservados. O rollback de aplicação consiste em voltar a versão do executável; a versão anterior não entenderá schema v6, portanto não se deve abrir esse banco com builds antigos sem restaurar backup.

## Retomada — variantes, revisão e sugestões locais (2026-12-03)

- Schema SQLite v20 adiciona `translation_revisions`, com snapshot exato do texto corrigido, contexto, variante natural, literal e explicativa, horário da revisão e vínculo opcional `restored_from_id`. A migração v19→v20 é aditiva; backup/restore valida a tabela v20. Reverter o executável exige restaurar backup antes de abrir o banco com uma versão antiga.
- Histórico permite editar as três variantes e salvar uma revisão humana. A restauração cria outra revisão apontando para a original; nenhuma versão é substituída. Revisões são reutilizadas automaticamente apenas para jogo/ROM, texto e contexto exatamente iguais e têm precedência sobre Ollama. Correções mudam a chave textual e não reaproveitam a tradução revisada antiga.
- Busca aproximada é acionada manualmente na tela de Histórico. Compara NFC conservador (não remove pontuação nem espaços), até 200 diálogos/fontes de até 200 code points, sugere até três resultados com similaridade textual mínima de 72% e não preenche nem aplica variantes. O rótulo não representa confiança tradutória.
- `excludeFromReview` já é consultado pelo gerador de exercícios de vocabulário: itens marcados deixam de ser selecionados para exercícios sem excluir texto/capturas do histórico. O glossário global/por ROM continua local.
- Sem provider remoto aprovado; comparação remota, armazenamento de credenciais, rate limit, circuit breaker e estimativa de custo são não aplicáveis até aprovação de um provider externo. Ollama permanece local e opt-in.

### Evidências desta retomada

- `cargo test -p kotobaboy-storage --locked`: passou 42/42, incluindo variantes exatas por jogo/contexto, revisão append-only, rollback e invalidade após correção do texto.
- `npm run check`: passou; arquitetura 175 TypeScript/9 regras, Angular 156/156, lint/formatação, rustfmt, Clippy e workspace Rust (115 testes ativos; 3 integrações live opcionais ignoradas).
- `npm run build`: passou; Angular production e `cargo build -p kotobaboy-desktop --release --locked`. Aviso já existente: SCSS do emulador 11,16 KiB / 8 KiB.
- A primeira tentativa de `npm run build` revelou que `@angular/service-worker` estava no lockfile mas ausente de `node_modules`. `npm ci --prefix apps/desktop` restaurou 562 pacotes e reportou zero vulnerabilidades; o build repetido passou.
- Para o erro do CI, `cargo build -p kotobaboy-desktop --release --locked` passou localmente após criar `target/third-party-resources`, ausente na compilação standalone. `.github/workflows/windows.yml` agora cria o diretório antes do passo Rust Release. O passo posterior `npm run package` continua gerando os avisos/licenças reais. Não foi executado novo GitHub Actions remoto, então a correção remota ainda precisa de uma execução.
- Não foi executado package/instalação nem QA visual da interface. O usuário reservou QA manual para a rodada final.

## Limitações e pendências

EXP-05 permanece **PARCIAL** até o QA visual/manual em desktop. Revisões e sugestões aproximadas são estritamente locais; sugestões nunca substituem o cache exato. A integração de exclusão é no gerador de exercícios de vocabulário, não apaga texto e não é apresentada como métrica de proficiência. Provider externo segue não aplicável sem aprovação.
