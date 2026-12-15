# Regras de Segurança, Privacidade, Dependências e Git

## Segurança e privacidade

- ROMs, saves, frames, histórico e dados pessoais permanecem locais; nunca baixe, distribua ou commite ROMs comerciais ou BIOS proprietárias.
- Nunca inclua credenciais, secrets ou caminhos pessoais em logs, relatórios ou artefatos de CI.
- Tauri usa capabilities mínimas e CSP restrita; trate documentos importados (PDF/EPUB/CBZ) como conteúdo não confiável.
- Nunca exponha mocks de teste ou flags CDP (`--remote-debugging-port`) em builds de produção; o isolamento Desktop via `KOTOBABOY_APP_DATA_DIR` / `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` é exclusivo da execução de testes.
- Mantenha bloqueios de segurança/licenciamento ativos até aprovação formal dos gates: `EXP-18` (plugins executáveis externos), `EXP-21B` (SNES) e `EXP-21C` (NDS).

## Dependências, toolchain e Git

- Use fontes oficiais e dependências fixadas nos lockfiles (`package-lock.json`, `Cargo.lock`, `native/dependencies.lock.json`, `services/ocr-worker/requirements.lock`).
- Inspecione `git status` antes de editar; preserve todas as alterações locais.
- Não use reset/clean destrutivo, force push nem realize `git commit` ou `git push` sem solicitação explícita do usuário.
