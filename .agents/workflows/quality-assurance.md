# Workflow: Garantia de Qualidade (QA)

1. Validar arquitetura, formatação, lint e unitários:
   - `npm run check:architecture`
   - `npm run format:check`
   - `npm run lint`
   - `npm test`
2. Validar E2E Web:
   - `npm run test:e2e:web`
3. Validar Rust/nativo:
   - `npm run rust:fmt`
   - `npm run rust:clippy`
   - `npm run rust:test`
4. Validar E2E Desktop (quando `target/release/kotobaboy-desktop.exe` estiver compilado):
   - `npm run test:e2e:desktop`
5. Registrar resultados medidos, limitações e pendências no relatório `docs/development/reports/`.
