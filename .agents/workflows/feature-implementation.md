# Workflow: Implementação de Feature (SDD)

1. Ler `AGENTS.md` e as regras aplicáveis em `.agents/rules/`.
2. Consultar a especificação/relatório existente (`docs/roadmap/expansao/` ou `docs/consolidation/status.json`).
3. Auditar código e testes existentes antes de propor alterações.
4. Implementar incrementalmente preservando contratos e isolamento.
5. Adicionar/atualizar testes unitários (`Vitest`/`Cargo Test`/`Pytest`) e E2E (`Playwright`) quando aplicável.
6. Executar os Quality Gates impactados (`check:architecture`, `lint`, `test`, `rust:fmt`, `rust:clippy`, `rust:test`, `test:e2e:web`, `test:e2e:desktop`).
7. Atualizar documentação, matriz de cobertura/consolidação e relatório com métricas reais observadas.
