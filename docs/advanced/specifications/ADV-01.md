# ADV-01 — Especificação: Game Compatibility Center

- **Data**: 2026-12-15
- **Origem**: `EXP-01`, `EXP-04`, `EXP-14`, `CON-02`, `CON-05`, `CON-10`
- **Dependência**: `ADV-00`

## 1. Contratos e invariantes

- [compatibility.model.ts](../../../apps/desktop/src/app/features/library/models/compatibility.model.ts): define `CapabilityKey` (15 capacidades separadas, diferenciando `audio_pcm` de `audio_audible`), `CapabilityResult` (`VERIFIED`, `PARTIAL`, `FAILED`, `UNKNOWN`, `UNSUPPORTED`), `CapabilityObservation`, `CompatibilityManifestV1` e `CompatibilitySummary`.
- [compatibility.util.ts](../../../apps/desktop/src/app/features/library/utils/compatibility.util.ts):
  - `isObservationOutdated`: detecta mudanças de `coreVersion` (`mgba-0.10.5`) ou `abiVersion` (`abi-v4`) sem apagar histórico.
  - `parseAndValidateCompatibilityManifest`: rejeita JSON malformado, `schemaVersion !== 1`, SHA-256 inválido, IDs desconhecidos e observações `VERIFIED` sem `evidenceRef`.
  - `exportCompatibilityManifest`: sanitiza caminhos pessoais do Windows antes de exportar.
- [compatibility.service.ts](../../../apps/desktop/src/app/features/library/services/compatibility.service.ts) integrado à [LibraryPage](../../../apps/desktop/src/app/features/library/library.page.ts) com filtro de compatibilidade e status no painel `Detalhes`.

## 2. Casos de teste

- `ADV-01-T01`..`T03`: [compatibility.util.spec.ts](../../../apps/desktop/src/app/features/library/utils/compatibility.util.spec.ts)
- `ADV-01-T04`: [library.spec.ts](../../../apps/desktop/e2e/web/library/library.spec.ts)
