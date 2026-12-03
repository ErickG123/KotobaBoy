# KB-EXP-22 — Garantia de qualidade

**Status: PARCIAL.** As verificações locais automatizadas do workspace foram executadas; a aceitação real no desktop, testes de duração, hardware variável e CI remoto não foram concluídos.

## Evidências automatizadas atuais

- `npm run check`: doctor, arquitetura, 9 testes de arquitetura, Prettier, ESLint, testes Angular, rustfmt, Clippy e workspace Cargo. Na última execução válida: arquitetura 127 arquivos TypeScript; Angular 57/57; armazenamento 24 testes; três integrações OCR/Ollama foram ignoradas por dependências locais.
- `npm run build`: Angular production e `cargo build -p kotobaboy-desktop --release --locked` passaram. Aviso conhecido: SCSS do emulador excede o budget de 8 KiB por 2,72 KiB.
- `scripts/build-mgba.ps1 -Configuration Release`: CTest nativo documentado pelo status anterior, 1/1.
- Teste live de OCR/CPAL e confirmação auditiva anterior estão registrados em `KB-EXP-00`; playback audível foi confirmado pelo usuário. Essa confirmação não cobre a nova build atual.

## Gates ainda sem evidência

CI remoto, pacote/instalação limpa, upgrade, assinatura, desktop responsivo durante OCR e uso com dispositivo de áudio ausente foram reservados para QA manual. Ainda faltam benchmark pareado, session soak de 30 min, DPI/múltiplos monitores, screen-reader/teclado e threat review completa de import/restore. Não declarar release aprovada.

O roteiro executável manual está em `docs/qa/KotobaBoy-uso-e-roteiro-de-QA.md`.

## Follow-up: preview de backup e CI remoto

- A implementação de dry-run do backup foi adicionada e validada localmente. `npm run check` passou nesta revisão com arquitetura 127 TS, 9 testes arquiteturais, Angular 59/59 e Rust workspace; storage passou 25/25. `npm run build` também passou com Angular production e Tauri Release.
- A execução GitHub Actions `47027676080`, commit `ad38b615db7130b7684beff42b509930f50bcd87`, terminou em `failure`. A API de jobs registra a etapa agregada `Frontend lint, tests, and build` como falha; todas as etapas anteriores do job foram concluídas com sucesso e as etapas seguintes foram ignoradas. O log detalhado exige autenticação e não ficou disponível neste ambiente, então não atribuo a falha a um comando específico.
- Para a próxima execução, `.github/workflows/windows.yml` separa lint, testes e build em etapas próprias. O YAML foi analisado localmente e todas as actions continuam fixadas por SHA. O resultado remoto após esse ajuste ainda não foi observado; não declarar CI verde.
