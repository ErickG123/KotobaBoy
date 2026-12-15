# Especificação — ADV-03: Game Font Studio

- **Origem**: `ADV-03`, `EXP-03`, `EXP-04`, `CON-04`, `CON-05`
- **Dependência**: `ADV-02`
- **Escopo**: Catálogo de glifos pixelados por ROM/perfil, fingerprint 64-bit, matching por distância de Hamming com abstenção explícita e preservação de dakuten/handakuten/kana pequeno, além de exportação/importação de tabelas de caracteres versionadas.

## Contratos

- `apps/desktop/src/app/features/ocr-lab/models/font-studio.model.ts`:
  - `FontGlyphSample` (`romSha256`, `character`, `unicodeCodePoints`, `fingerprintHex`, `reviewState`: `'synthetic' | 'unreviewed' | 'human_reviewed' | 'rejected'`)
  - `FontGlyphMatch` (`hammingDistance`, `marginToSecondBest`, `abstained`, `abstentionReason`)
  - `VersionedCharTable` (`schemaVersion: 1`, `preservedVariants: 'exact-code-points-no-dakuten-collapse'`)
  - `FontAtlasSummary` (`holdoutEvaluated: false`, `accuracyClaimStatus: 'not_evaluated_without_reviewed_holdout'`)

## Critérios de aceite

1. Dakuten (`ば`), handakuten (`ぱ`) e kana pequeno (`っ`) nunca são colapsados ou normalizados em um mesmo glifo.
2. Amostras rejeitadas são ignoradas no matching; distâncias acima do limiar ou margens ambíguas geram abstenção explícita.
3. Tabela versionada de caracteres preserva code points exatos em round-trip JSON.
4. Nenhuma métrica de acurácia em holdout real é reivindicada sem corpus revisado por humanos.
