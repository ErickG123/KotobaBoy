# Regras de Testes do KotobaBoy

- Preserve testes unitários existentes: Vitest (`apps/desktop`), Cargo Test (`crates/` e `apps/desktop/src-tauri`) e Pytest (`services/`). Não substitua testes unitários por E2E.
- Novas features devem avaliar necessidade de testes E2E Web e, quando envolverem runtime nativo/SQLite/mGBA/OCR, testes Rust ou E2E Desktop.
- Correções de bugs devem incluir teste de regressão sempre que viável.
- Diferencie explicitamente E2E Web (Angular + Chromium + mock estrito de IPC Tauri) de E2E Desktop (binário Tauri real no Windows via WebView2 CDP). Nunca apresente mocks como prova de funcionamento nativo.
- Não utilize dados pessoais, saves privados ou ROMs comerciais sem autorização.
- Não remova ou desabilite testes para aprovar builds e não apresente resultados fictícios ou não executados.
- Execute as suítes impactadas antes de concluir alterações e atualize `docs/testing/test-coverage-matrix.md` quando novas features forem cobertas.
