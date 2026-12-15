# Relatório CON-01 — Isolamento Desktop, Persistência SQLite e Central de QA

Data: 2026-12-15

## Escopo

Resolução do isolamento real de dados no modo Desktop E2E no Windows, validação de persistência SQLite v31 no binário Tauri real via WebView2 CDP e criação do runner unificado `scripts/qa.ps1`.

## Alterações realizadas

- [apps/desktop/src-tauri/src/commands/mod.rs](../../../apps/desktop/src-tauri/src/commands/mod.rs): adicionados `resolve_app_data_dir` e `resolve_app_cache_dir` (validando caminho absoluto para `KOTOBABOY_APP_DATA_DIR` e `KOTOBABOY_APP_CACHE_DIR`) e teste unitário `reject_relative_override_directory`.
- Atualizados os pontos de resolução de diretório em `main.rs`, `commands/backup.rs`, `commands/components.rs`, `commands/library.rs`, `commands/ocr.rs`, `commands/emulator/save_state.rs` e `commands/study/dialogue.rs`.
- [apps/desktop/e2e/fixtures/desktop-process.fixture.ts](../../../apps/desktop/e2e/fixtures/desktop-process.fixture.ts): configura `KOTOBABOY_APP_DATA_DIR` e `KOTOBABOY_APP_CACHE_DIR` para diretórios temporários exclusivos por execução.
- [apps/desktop/e2e/desktop/smoke/desktop-smoke.spec.ts](../../../apps/desktop/e2e/desktop/smoke/desktop-smoke.spec.ts): valida criação de `kotobaboy.sqlite3` dentro do diretório isolado.
- [apps/desktop/e2e/desktop/integration/desktop-runtime.spec.ts](../../../apps/desktop/e2e/desktop/integration/desktop-runtime.spec.ts): valida criação e listagem real de perfil (`create_learner_profile` / `list_learner_profiles`) no SQLite isolado via IPC Rust.
- [scripts/qa.ps1](../../../scripts/qa.ps1): central de QA (`-Suite Web|Desktop|Native|Visual|Upgrade|Security`).

## Resultados medidos

- `cargo fmt --all -- --check`, `cargo clippy --workspace --all-targets --locked -- -D warnings`, `cargo test --workspace --locked` e `cargo build -p kotobaboy-desktop --release --locked`: **PASS**.
- `npm run test:e2e:desktop`: **2/2 aprovados** contra o binário Release reconstruído (`desktop-smoke.spec.ts` e `desktop-runtime.spec.ts`).
- `.\scripts\qa.ps1 -Suite Security` (`validate-consolidation.mjs` + `check:architecture` + `lint`): **PASS**.

## Próxima ação

Executar `CON-02` (benchmark pareado de runtime e validação de controles/áudio) e `CON-18` (validação explícita de upgrade/migrations v31 via `.\scripts\qa.ps1 -Suite Upgrade`).
