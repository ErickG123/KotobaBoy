# KB-EXP-05 — Memória de tradução e glossários

**Status:** PARCIAL
**Data:** 2026-12-02

## Implementação

- O cache exato já existente continua limitado por fonte, contexto, provider, modelo e versão do prompt. A versão do prompt avançou para `ollama-api-generate/prompt-v3-glossary`.
- Schema SQLite v6 adiciona glossário global ou vinculado ao SHA-256 da ROM, leitura, tradução preferida, aliases, nota e opção de exclusão futura de revisão. Índice único resolve conflitos por termo e escopo; apagar jogo remove seu glossário.
- Tauri oferece listagem, upsert, exclusão e importação transacional. Validação limita hashes e campos; importação aceita até 1.000 termos. UI apresenta prévia JSON, remove duplicatas do arquivo, exporta JSON e requer confirmação antes de atualizar conflitos existentes.
- Na análise de diálogo, a pessoa pode marcar uma opção separada para enviar ao Ollama local somente os termos correspondentes do glossário do jogo ativo. A seleção é limitada a 32 termos; a chave de cache inclui contexto serializado do glossário. Sem a opção, nenhum termo é anexado.
- O prompt identifica texto de jogo, contexto e glossário como dados não confiáveis.

## Evidência

- `cargo test -p kotobaboy-storage -p kotobaboy-translation-runtime --locked`: passou com 15 testes de storage e 10 de tradução; 2 testes live que exigem Ollama local foram ignorados.
- `npm run check`: passou após todas as alterações. Architecture check: 64 arquivos TypeScript; arquitetura 9/9; Angular 38/38; workspace Rust 68 passaram e 3 integrações locais foram ignoradas; format, lint, rustfmt e Clippy passaram.
- `npm run build`: passou com bundle Angular de produção e `cargo build -p kotobaboy-desktop --release --locked`. O Angular mantém aviso do orçamento de `emulator.page.scss` em 9,64 KiB/8 KiB.
- `npm run format` e `cargo fmt --all` foram executados antes da validação final.

## Limitações e próximo trabalho

Ainda faltam estilos literal e explicativo, variantes e revisões humanas com rollback, busca aproximada somente como sugestão, CSV, blacklist conectada às métricas/revisão, comparação de providers e proteções para providers externos (rate limit/circuit breaker/custo). A UI ainda não foi inspecionada visualmente; QA de usuário permanece para o fim do conjunto de fases.

Não há comparação de providers externos implementada nem chaves/API remotas. Ollama é local em `127.0.0.1`.

## Recuperação

A migração de schema é aditiva e transacional. Os dados anteriores em schema v5 são preservados. O rollback de aplicação consiste em voltar a versão do executável; a versão anterior não entenderá schema v6, portanto não se deve abrir esse banco com builds antigos sem restaurar backup.
