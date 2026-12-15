# KB-EXP-06 — Contexto da aventura e base de conhecimento

**Status:** PARCIAL
**Data:** 2026-12-03

## Implementado

- Schema SQLite v7 adiciona entidades por jogo (personagem, local, item, missão, evento, termo) com aliases e afirmações vinculadas a uma captura, sessão e origem: observação, inferência ou confirmação humana.
- Tela Contexto da aventura permite criar entidades e afirmações manualmente, inspecionar o texto fonte e montar uma prévia de contexto. Não há geração automática de fatos ou ingestão externa.
- Retrieval valida que cursor, jogo e sessão pertencem juntos; retorna apenas afirmações até `dialog_id`, com limite de 128 afirmações consultadas e orçamento de 4.000 caracteres. Para tradução, é opt-in separado e limitado a 500 caracteres, combinado com diálogos recentes dentro do limite total do provider.
- `list_dialogs` agora retorna sessionId para filtrar evidências da sessão atual. O cache de tradução diferencia o contexto resultante.
- O prompt existente codifica contextos como JSON e os descreve como dados não confiáveis. O antisspoiler limita o material recuperado, sem afirmar controle sobre conhecimento prévio do Ollama.

## Evidência

- `cargo test -p kotobaboy-storage --locked`: 16 testes passaram, incluindo isolamento entre jogo/sessão, rejeição de cursor de outra sessão e fatos posteriores ao cursor.
- `cargo check -p kotobaboy-desktop --locked`: passou após registrar os comandos Tauri da feature.
- `npm run check`: passou em 2026-12-03; arquitetura 67 arquivos/9 testes, Angular 38 testes, Rust 69 passaram, 3 integrações locais opcionais ignoradas; lint, format, rustfmt e Clippy passaram.
- `npm run build`: passou Angular production e Tauri Release locked. Aviso existente: `emulator.page.scss` 9,64 KiB/8 KiB.
- Testes unitários e build não substituem inspeção visual da UI; QA manual continua reservado para o final.

## Limitações

A tabela atual não registra branch de save state; usa sessão do aplicativo e cursor monotônico de diálogo. Ainda faltam perfis linguísticos de falantes, atribuição/correção de falante, merge/split, editar/excluir afirmações com revisão/rollback, conflitos contraditórios apresentados na UI, filtros completos e links de evidência navegáveis. O modo antisspoiler não pode impedir o modelo de usar conhecimento prévio.

## Recuperação

Schema v7 é aditivo sobre v6. Builds anteriores não entendem o schema novo; para reverter o executável, restaure junto uma cópia do banco feita antes da migração. Entidades e afirmações são apagadas em cascade quando jogo ou diálogo fonte é apagado.

## Follow-up — revisões recuperáveis e cursor ativo (2026-12-03)

- Schema v21 adiciona `knowledge_assertions.deleted_at` e `knowledge_assertion_revisions`. Editar ou arquivar preserva a afirmação anterior (texto e origem); restaurar uma revisão também registra o estado substituído. A migração v20→v21 é aditiva e backups declarados como v21 precisam da tabela de revisões.
- A interface permite editar afirmação/origem, abrir o histórico, restaurar uma revisão e arquivar com confirmação. Fatos arquivados não entram no retrieval; a evidência original continua associada e permanece navegável para o diálogo de origem.
- Teste novo cobre edição, origem, histórico, arquivamento, exclusão do contexto e restauração. `cargo test -p kotobaboy-storage --locked` passou 43/43. `npm run check` passou: arquitetura 178 TypeScript/9 testes, Angular 160/160, Rust workspace 116 passaram/3 integrações live opcionais ignoradas, lint/formatação/rustfmt/Clippy. `npm run build` passou Angular production e Tauri Release locked. Aviso Angular existente: `emulator.page.scss` 11,16 KiB/8 KiB.
- O smoke NSIS de CI foi atualizado para exigir schema v21 e `knowledge_assertion_revisions`; o instalador efêmero do runner não foi executado. O CI remoto permanece sem validação após a correção do caminho de recursos.

## Limitações restantes

- Afirmações são globais por jogo dentro do banco local, não por perfil de aprendiz. Branch de save state não é fornecido pelo runtime; o cursor ainda é sessão/captura monotônica. O usuário não pode alternar para histórico completo de outro branch.
- Perfis de fala por personagem, seleção/correção manual de falante, merge/split de entidade, resolução de fatos contraditórios e seleção avançada por origem ainda não existem. Entidades e aliases podem ser cadastrados manualmente.
- A UI mostra a fonte textual e link para abrir o diálogo; não oferece navegação para o ponto exato dentro de uma trilha/branch. A busca de contexto é limitada a texto de afirmação e nome canônico, até 128 afirmações e 4.000 caracteres.
- Antisspoiler limita os dados recuperados até o cursor, mas não pode controlar conhecimento prévio do modelo. Corpus sintético cobre isolamento de jogo/sessão/cursor; prompt injection, contradições, ramo de rewind e QA visual/manual ainda dependem de validação futura.

Schema v21 não é reversível por downgrade in-place. Para voltar a um binário anterior, feche o app e restaure um backup do banco criado antes da migração; revisões de afirmação são mantidas append-only no banco atual.

## Follow-up — perfis de fala e atribuição manual (2026-12-03)

- Schema v23 adiciona perfis de fala associados a entidades do tipo personagem, separados por jogo. Os campos opcionais registram pronomes, honoríficos, formalidade, contrações, variedade/dialeto e expressões observadas; exemplos de uso continuam ligados às capturas atribuídas, sem classificador automático de identidade.
- A página permite salvar/editar o perfil e atribuir manualmente um diálogo da sessão ao falante. “Falante não identificado” remove a atribuição. Storage e triggers recusam vínculos entre jogos diferentes; apagar uma captura ou personagem remove relações por cascade.
- Evidências: storage 45/45, `cargo clippy -p kotobaboy-storage --all-targets --locked -- -D warnings`, `cargo check -p kotobaboy-desktop --locked`, `npm run check` (178 arquivos TS, arquitetura 9/9, Angular 160/160, Rust workspace completo; 3 integrações live opcionais ignoradas) e `npm run build` incluindo Tauri Release locked passaram. Aviso SCSS existente: 11,16 KiB/8 KiB.
- Limitações: perfis e atribuições são por jogo, não por aprendiz; não há histórico de alterações de atribuição, resolução/merge de entidades, navegação por branch de save state nem ligação automática com atribuições editoriais do OCR. QA visual/manual segue para a rodada final. A migração v22→v23 é aditiva; builds antigos exigem restore de backup pré-migração.

## Follow-up — merge/split, conflitos, histórico de falantes e escopo de histórico (2026-12-15)

- Schema v30 (`PRAGMA user_version=30`) adiciona `knowledge_assertion_conflicts` e `dialog_speaker_assignment_history`, com atualização do smoke `scripts/smoke-nsis-ci.ps1` para v30.
- `crates/storage/src/knowledge.rs` implementa:
  - `merge_knowledge_entities` (transacional: combina aliases sem duplicatas até 16, transfere afirmações, migra perfil de fala e atribuições quando aplicável, remove a entidade de origem);
  - `split_knowledge_entity` (transacional: cria nova entidade, remove o nome da lista de aliases da origem e transfere afirmações selecionadas);
  - `flag_knowledge_assertion_conflict` e `resolve_knowledge_assertion_conflict` (ordenação canônica `(a < b)`, resolução com escolha de afirmação vencedora e arquivamento opcional com revisão append-only da perdedora, ou manutenção de ambas com nota);
  - `assign_dialog_speaker` agora grava alterações em `dialog_speaker_assignment_history`, exposto via `list_dialog_speaker_assignment_history`;
  - `context_bundle_with_scope(..., include_all_sessions)` permite alternar na prévia entre sessão atual (padrão antisspoiler de sessão) e histórico completo do jogo até o cursor selecionado.
- Comandos Tauri registrados em `apps/desktop/src-tauri/src/commands/study/knowledge.rs` e `main.rs`; UI integrada em `story-context.page.html` / `story-context.page.ts` / `story-context.service.ts`.
- Evidências: `kotobaboy-storage` 63/63, `npm run check:architecture` (235 TS), `npm run test:architecture` (9/9), `npm run lint`, `npm test` (64 arquivos, 234 testes), `rust:fmt`, `rust:clippy` (`-D warnings`), `rust:test` (workspace completo, 3 integrações live opcionais ignoradas) e `ng build` + `cargo build -p kotobaboy-desktop --release --locked` passaram. Aviso SCSS existente: `emulator.page.scss` 11,98 KiB/8 KiB. Nota ambiental: `npm run doctor` falha na verificação de `npm` global (`12.2.3` em `%APPDATA%\npm` vs `11.5.2` esperado), contornado com Node `24.18.0`/CMake `3.27.4`/Ninja `1.11.1` isolados em `.tools/` e `npm@11.5.2` para `npm ci`.
- Permanece PARCIAL: isolamento de entidades/afirmações por aprendiz (`learner_profiles`), branch real de save state no emulador e QA visual/manual no desktop instalado.

## Follow-up — isolamento por aprendiz e rastreamento de branch (2026-12-15)

- Schema v31 (`PRAGMA user_version=31`) adiciona `profile_id` em `knowledge_entities`, `knowledge_assertions`, `speaker_profiles`, `knowledge_assertion_conflicts` e `dialog_speaker_assignment_history`, além de `branch_id` em `knowledge_assertions`.
- `AppSession` agora rastreia `active_branch` (reiniciado em `"main"` ao iniciar/encerrar sessão e incrementado para `"branch-N"` ao carregar save state ou slot em `save_state.rs`).
- `StoryContextPage` permite selecionar o perfil de aprendiz e filtrar a prévia pelo ramo (`branch`) atual após load/rewind.
- Evidências: `kotobaboy-storage` 64/64 (incluindo `knowledge_context_isolates_by_learner_profile_and_filters_branch_id`), Angular 236/236, `check:architecture`, `lint`, `ng build`, `rust:fmt`, `rust:clippy` e `rust:test` passaram.
- Permanece PARCIAL apenas pelo QA visual/manual no desktop instalado (e pela ressalva conhecida de que antisspoiler não controla conhecimento prévio do modelo Ollama).
