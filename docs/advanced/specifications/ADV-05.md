# Especificação — ADV-05: Game Scenario Runner V2 e Session Replay

- **Origem**: `ADV-05`, `KB-AUX-QA-02`, `EXP-01`, `EXP-13`, `CON-02`, `CON-10`
- **Dependências**: `ADV-00`, `ADV-01`
- **Escopo**: Manifesto versionado de replay de inputs por frame, fila limitada de gravação, validação estrita de ROM SHA-256 / ABI do core / ordem de frames, scheduler determinístico com neutralização de teclas ao encerrar/divergir/cancelar, preservando `local-rom-runtime.spec.ts` e fixtures homebrew.

## Critérios de aceite

1. Manifesto rejeita JSON truncado, hash/ABI incompatível e eventos fora de ordem.
2. Scheduler aplica press/release por frame, verifica `ReplayCheckpointRef` e neutraliza teclas em conclusão, divergência ou cancelamento.
3. Suíte `local-rom` permanece opt-in e isolada da ROM original.
