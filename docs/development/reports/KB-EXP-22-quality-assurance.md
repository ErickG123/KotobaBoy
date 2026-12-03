# KB-EXP-22 — Garantia de qualidade

**Status: PARCIAL.** As verificações automatizadas locais passaram, mas o soak de áudio de 30 minutos falhou no limite de underruns. A aceitação visual/manual no desktop, hardware variável e CI remoto continuam pendentes.

## Evidências automatizadas atuais

- `npm run check` (2026-12-03): passou doctor, arquitetura (128 arquivos TypeScript), 9 testes de arquitetura, Prettier, ESLint, Angular (60/60), rustfmt, Clippy e workspace Cargo (83 testes passaram; três integrações live de OCR/Ollama foram ignoradas por dependências locais).
- `npm run build` (2026-12-03): Angular production e `cargo build -p kotobaboy-desktop --release --locked` passaram. Aviso conhecido: SCSS do emulador excede o budget de 8 KiB por 2,72 KiB.
- `scripts/build-mgba.ps1 -Configuration Release`: CTest nativo documentado pelo status anterior, 1/1.
- Teste live de OCR/CPAL e confirmação auditiva anterior estão registrados em `KB-EXP-00`; playback audível foi confirmado pelo usuário. Essa confirmação não cobre a nova build atual.

## Gates ainda sem evidência

CI remoto, pacote/instalação limpa, upgrade, assinatura, desktop responsivo durante OCR e uso com dispositivo de áudio ausente foram reservados para QA manual. O soak abaixo falhou e requer investigação antes da release; ainda faltam benchmark pareado, DPI/múltiplos monitores e screen-reader/teclado. Não declarar release aprovada.

O roteiro executável manual está em `docs/qa/KotobaBoy-uso-e-roteiro-de-QA.md`.

## Follow-up: preview de backup e CI remoto

- A implementação de dry-run do backup foi adicionada e validada localmente. `npm run check` passou nesta revisão com arquitetura 127 TS, 9 testes arquiteturais, Angular 59/59 e Rust workspace; storage passou 25/25. `npm run build` também passou com Angular production e Tauri Release.
- A execução GitHub Actions `47027676080`, commit `ad38b615db7130b7684beff42b509930f50bcd87`, terminou em `failure` na etapa agregada de lint/testes/build do frontend; todas as etapas anteriores do job passaram e as seguintes foram ignoradas.
- A execução `47029529270`, commit `92f57fe8d964fae60b8a9570da7fd1a00da46886`, passou por lint e testes frontend separados, mas falhou em `Frontend and desktop production build`, que ainda combinava Angular e Cargo Release. A API de jobs registra o passo, mas o log detalhado exige autenticação e não ficou disponível neste ambiente; não atribuo a falha a um subcomando específico.
- `.github/workflows/windows.yml` agora separa lint, testes, Angular production e Rust desktop release. O YAML foi analisado localmente e todas as actions continuam fixadas por SHA. A próxima execução remota ainda não foi observada; não declarar CI verde.
- `docs/security/threat-model.md` registra as fronteiras auditadas, controles observados, riscos residuais e gates de release. É revisão de código, não pentest.
- A observação do teste live encontrou logs de terceiro que continham o caminho local do modelo OCR. O worker agora retorna mensagens sanitizadas e o leitor nativo descarta `stderr`; teste Python 4/4, rustfmt, Clippy e testes da biblioteca OCR passaram. A captura de logs da execução curta atual não contém caminho local nem linhas de diagnóstico do worker.
- A navegação para fora de `/reading-sources` agora invalida leitura/digest pendentes de PNG/TXT antes de iniciar OCR ou atualizar resultados. Teste Angular da página cobre fechamento durante leitura do PNG; suite Angular isolada passou 60/60.
- O teste live curto com o código atual passou (12,13 s): OCR frio 6.891 ms, OCR morno 441 ms, 58,48 FPS durante a inferência, frames/áudio ativos e cancelamento confirmado.
- Comando PowerShell `$env:KOTOBA_LIVE_SESSION_SECONDS='1800'; ./scripts/measure-live-ocr.ps1` terminou após 1.862,32 s e falhou: no período longo registrou 6.255.565 underruns em 89.378.496 frames de callback (aprox. 7,0%, acima do limite de 5%); a fila estava dentro da capacidade e o stream permaneceu ativo. O teste curto não substitui essa falha. Investigar alimentação/temporização do ring buffer em uso prolongado antes de aprovar a estabilidade de áudio. O soak executou o binário de testes iniciado no commit `92f57fe`; não valida os ajustes locais posteriores de OCR/privacidade.
- Workflow Windows alterado para separar build Angular e release Rust. O YAML e pins das actions foram revisados localmente; a nova execução remota ainda depende de push e deve ser acompanhada. Os jobs remotos anteriores continuam falhos; CI ainda não está verde.
