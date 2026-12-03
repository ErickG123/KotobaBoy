# KB-EXP-21 — Content Source API

**Status: PARCIAL.** Local text and image sources use the Japanese language pipeline without starting the emulator. Users can explicitly save text snapshots to a local learner profile; original image persistence and shared learning provenance are not implemented.

## Implemented

- `/reading-sources` accepts pasted text or a user-selected `.txt` file, capped at 200,000 UTF-16 code units / 800 KiB before parsing.
- Line endings and Unicode NFC are normalized. The text content receives a stable SHA-256 identity for the current page session.
- Capability contract distinguishes `local-text` and `local-image`; text analysis is local, and bounded PNG OCR is desktop-only. Frames and replay are unavailable. Analysis calls existing local tokenization and grammar commands; no remote request or filesystem path is exposed to Tauri.
- Unsaved source text remains in component memory only. Explicitly saved captures keep a bounded text snapshot and provenance metadata in the local SQLite profile history; source images, original paths and external service data are not saved.

## Evidence

- Utility tests cover newline normalization, stable content identity, capability boundaries and size/empty rejection.
- `npm test -- --watch=false` passed 18 files / 57 tests.
- `npm run check` passed: architecture 127 TS files, architecture 9/9, Angular 57/57, formatting/lint, Rust fmt/Clippy/workspace tests.
- `npm run build` passed Angular production and Tauri Release locked. Existing emulator SCSS budget warning is 10.72 KiB / 8 KiB.

## Limitations

The capture history does not yet create `ContentSource`/`ContentCapture` domain entities, migrate game-dialog evidence, project profile-linked learning evidence, create vocabulary/cards, or integrate translation. It stores no image asset, so image cleanup is outside this history's lifecycle. The bounded PNG/OCR flow remains local and volatile, with optional region crops; reader position is stored separately by profile and edition hash in schema 19. Long text and recognized text are analyzed in bounded chunks. Reading formats are covered in KB-EXP-21A.

## Follow-up de qualidade

Texto de até 200.000 caracteres é processado em blocos limitados a 20.000 code points, preferindo pontuação/fim de linha e ajustando offsets UTF-16 à fonte completa. Testes cobrem reconstrução sem perda e caracteres suplementares.

## Persistência explícita de captura por perfil — schema 18

A tela agora carrega perfis de estudo e permite salvar explicitamente um snapshot de texto reconhecido ou importado. O histórico local registra perfil, tipo da fonte, hash, nome, texto e horário; não copia PNG nem caminho do arquivo. A listagem e exclusão são escopadas ao perfil, e o banco remove as capturas em cascade quando o perfil é apagado. Reabrir uma captura restaura apenas o snapshot textual para análise; a imagem original continua volátil.

A migração SQLite v17→v18 cria uma tabela e índice dedicados. Limites são validados no Rust e no schema: texto até 200.000 unidades UTF-16/800 KiB, nome até 160 caracteres e hash SHA-256 hexadecimal. Backup declara `reading_captures` obrigatório no schema 18; backups 16/17 continuam migráveis em staging.

Validações desta fase: `npm run check` passou com architecture 139 TypeScript files, regras 9/9, Angular 81/81, lint/format, Clippy e 103 testes Rust ativos; três integrações live opcionais foram ignoradas por dependência de serviços/modelos locais. `npm run build` passou Angular production e Tauri Release locked. `cargo test -p kotobaboy-storage --locked` passou 39/39. O build mantém o aviso SCSS existente do emulador (10,90 KiB/8 KiB). QA visual do desktop e OCR com worker real permanecem para o roteiro manual.
## Fonte de imagem adicionada

A tela também aceita PNG local de até 8 MiB/16 megapixels e invoca `recognize_crop` (worker OCR local) sem ROM ativa. O hash SHA-256 identifica a imagem durante a sessão; o texto reconhecido fica editável antes da análise por blocos. Cancelamento e navegação para fora invalidam a resposta e pedem cancelamento do worker. Não há persistência da imagem ou do OCR. O teste unitário verifica assinatura, dimensões, identidade e limites; OCR end-to-end com worker real fica para o roteiro manual.
