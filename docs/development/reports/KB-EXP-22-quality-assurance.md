# KB-EXP-22 — Garantia de qualidade

**Status: PARCIAL.** As verificações automatizadas locais passaram; após uma falha inicial, o soak de áudio de 30 minutos passou com compensação adaptativa limitada. A aceitação visual/manual no desktop, hardware variável e CI remoto continuam pendentes.

## Evidências automatizadas atuais

- `npm run check` (2026-12-03): passou doctor, arquitetura (128 arquivos TypeScript), 9 testes de arquitetura, Prettier, ESLint, Angular (60/60), rustfmt, Clippy e workspace Cargo (85 testes passaram; três integrações live de OCR/Ollama foram ignoradas por dependências locais).
- `npm run build` (2026-12-03): Angular production e `cargo build -p kotobaboy-desktop --release --locked` passaram. Aviso conhecido: SCSS do emulador excede o budget de 8 KiB por 2,72 KiB.
- `scripts/build-mgba.ps1 -Configuration Release`: CTest nativo documentado pelo status anterior, 1/1.
- Teste live de OCR/CPAL e confirmação auditiva anterior estão registrados em `KB-EXP-00`; playback audível foi confirmado pelo usuário. Essa confirmação não cobre a nova build atual.

## Gates ainda sem evidência

CI remoto, pacote/instalação limpa, upgrade, assinatura, desktop responsivo durante OCR e uso com dispositivo de áudio ausente foram reservados para QA manual. O soak atualizado passou, mas ainda faltam benchmark pareado, DPI/múltiplos monitores e screen-reader/teclado. Não declarar release aprovada.

O roteiro executável manual está em `docs/qa/KotobaBoy-uso-e-roteiro-de-QA.md`.

## Follow-up: preview de backup e CI remoto

- A implementação de dry-run do backup foi adicionada e validada localmente. `npm run check` passou nesta revisão com arquitetura 127 TS, 9 testes arquiteturais, Angular 59/59 e Rust workspace; storage passou 25/25. `npm run build` também passou com Angular production e Tauri Release.
- A execução GitHub Actions `47027676080`, commit `ad38b615db7130b7684beff42b509930f50bcd87`, terminou em `failure` na etapa agregada de lint/testes/build do frontend; todas as etapas anteriores do job passaram e as seguintes foram ignoradas.
- A execução `47029529270`, commit `92f57fe8d964fae60b8a9570da7fd1a00da46886`, passou por lint e testes frontend separados, mas falhou em `Frontend and desktop production build`, que ainda combinava Angular e Cargo Release. A API de jobs registra o passo, mas o log detalhado exige autenticação e não ficou disponível neste ambiente; não atribuo a falha a um subcomando específico.
- `.github/workflows/windows.yml` agora separa lint, testes, Angular production e Rust desktop release. O YAML foi analisado localmente e todas as actions continuam fixadas por SHA. Os runs separados estão registrados abaixo; não houve execução remota verde.
- `docs/security/threat-model.md` registra as fronteiras auditadas, controles observados, riscos residuais e gates de release. É revisão de código, não pentest.
- A observação do teste live encontrou logs de terceiro que continham o caminho local do modelo OCR. O worker agora retorna mensagens sanitizadas e o leitor nativo descarta `stderr`; teste Python 4/4, rustfmt, Clippy e testes da biblioteca OCR passaram. A captura de logs da execução curta atual não contém caminho local nem linhas de diagnóstico do worker.
- A navegação para fora de `/reading-sources` agora invalida leitura/digest pendentes de PNG/TXT antes de iniciar OCR ou atualizar resultados. Teste Angular da página cobre fechamento durante leitura do PNG; suite Angular isolada passou 60/60.
- O primeiro soak de 30 min no baseline `92f57fe` falhou com ~7,0% de underruns. A causa provável era drift entre produção PCM e consumo do dispositivo; o callback agora aplica resampling adaptativo limitado (±8%) pela ocupação da fila, com suavização, sem locks/alocações. Um teste determinístico cobre produtor 2% mais lento.
- Repetição no código atual: `$env:KOTOBA_LIVE_SESSION_SECONDS='1800'; ./scripts/measure-live-ocr.ps1` passou em 1.810,62 s, com 30,0 min de sessão, 101.280 frames (~56,3 FPS), stream ativo, 1.988.603 underruns/86.408.640 callbacks (2,30%), 45.055 descartes e fila final 2.168/16.384. As taxas ficaram abaixo do limite de 5%; evidencia a árvore de trabalho baseada em `852149d` com a correção de áudio local ainda não publicada. Isso não confirma audibilidade na build atual.
- Workflow Windows alterado para separar build Angular e release Rust. Run `47034402097` (`852149d`) e run `47039522123` (`623f71b`) passaram até o build Angular e falharam especificamente em `Rust desktop release build`; o check público reporta apenas exit code 1. A API de logs respondeu 403 sem autenticação para ambos. O `npm run build` local, incluindo Cargo Release, passou. A causa remota permanece indeterminada; CI não está verde.
- O passo Rust Release agora captura o diagnóstico e anexa as últimas 20 linhas redigidas/truncadas como anotação GitHub apenas em caso de falha. YAML e sintaxe PowerShell foram validados localmente; a anotação só poderá ser verificada no próximo run.
