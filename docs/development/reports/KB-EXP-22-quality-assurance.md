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
