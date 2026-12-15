# Especificação — ADV-04: Dialogue Reconstruction Engine

- **Origem**: `ADV-04`, `EXP-02`, `EXP-05`, `EXP-06`, `EXP-13`, `CON-04`, `CON-07`, `CON-10`
- **Dependência**: `ADV-02`
- **Escopo**: Reconstrução determinística de fragmentos de diálogo em unidades linguísticas imutáveis na origem, com heurísticas de continuidade, isolamento por ROM/sessão/ramo/ROI/falante, merge/split/undo transacional e medição explícita de corpus (`MEASURED` / `NOT_MEASURED`).

## Contratos

- `apps/desktop/src/app/features/history/models/dialogue-reconstruction.model.ts`:
  - `DialogueFragment`, `ReconstructionProposal`, `DialogueUnit`, `DialogueReconstructionState`, `LabeledDialoguePair`, `ReconstructionCorpusMetrics`.

## Critérios de aceite

1. Fragmentos fora de ordem são ordenados por `frameNumber`, `monotonicTimestampMs` e `id`, mantendo janela limitada.
2. Texto progressivo é consolidado sem apagar lineage; repetições legítimas e fronteiras de sessão/ramo/ROI/falante são preservadas.
3. Operações de `merge`, `split` e `undo` são transacionais, bloqueiam mistura entre ramos/sessões e marcam `derivedInvalidatedAt`.
4. `evaluateReconstructionCorpus([])` retorna `NOT_MEASURED` sem inventar precisão/recall.
