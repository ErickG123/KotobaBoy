# KB-EXP-22 — Garantia de qualidade

**Status: PARCIAL.** As verificações automatizadas locais passaram; a execução remota mais recente (2026-12-04, run 47318048867) também passou, incluindo Rust desktop Release e smoke NSIS isolado. A aceitação visual/manual no desktop, hardware variável, upgrade e benchmark pareado continuam pendentes.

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

## Revisão de qualidade após novas fases

O relatório é cumulativo; os números históricos acima pertencem aos commits indicados por cada follow-up. No estado em 2026-12-03, foram repetidos:

- `npm run check`: exit 0; doctor, arquitetura com 139 arquivos TypeScript, 9/9 regras, Prettier, ESLint, Angular 81/81, rustfmt, Clippy e Rust workspace (103 testes ativos; três integrações opcionais ignoradas por ausência de serviços/modelos locais).
- `npm run build`: exit 0; Angular production e Tauri Release locked. O alerta existente do `emulator.page.scss` permanece em 10,90 KiB para budget de 8 KiB.
- `python -m unittest discover -s services/ocr-worker/tests -v`: 4/4; `python -m unittest discover -s tools/ocr-benchmark -v`: 1/1.
- `./scripts/build-mgba.ps1 -Configuration Release`: build nativo e CTest `mgba-shim-smoke` 1/1.
- A feature EXP-21 persiste snapshots textuais apenas por ação explícita e perfil (schema 18). O threat model foi atualizado para descrever restore disponível e o fato de que PNG original não integra o histórico.

O executável `gh` não está instalado no ambiente, portanto o estado remoto dos pushes atuais não foi consultado. Não marcar CI como aprovado sem essa evidência. Permanecem como gates de QA: áudio audível no build atual, UI/OCR concorrentes no desktop, dispositivo ausente, instalação/upgrade, backup/restore incluindo recuperação, DPI/tela múltipla, teclado e leitor de tela. O usuário planeja executar os testes manuais amanhã. EXP-22 permanece **PARCIAL**, e EXP-23 permanece bloqueada para publicação.

## Plano de verificação desta revisão

| ID | Requisito | Fixture / ambiente | Comando | Resultado |
|---|---|---|---|---|
| QA-22-01 | Arquitetura, lint, UI e regressões Rust | Windows x64 local; fixtures homebrew do repositório | `npm run check` | Passou; Angular 81/81, arquitetura 139 arquivos e 9/9 regras, Rust 103 testes ativos; três testes live opcionais ignorados. |
| QA-22-02 | Build de produção | Windows x64, toolchain MSVC/CMake/Ninja detectada pelo doctor | `npm run build` | Passou Angular production e Tauri Release locked; SCSS `emulator.page.scss` 10,90/8 KiB continua como alerta. |
| QA-22-03 | Protocolo e redação de erros OCR | Testes unitários do worker Python | `python -m unittest discover -s services/ocr-worker/tests -v` | Passou 4/4. |
| QA-22-04 | Dados de ground truth Unicode | Fixtures sintéticas versionadas do benchmark | `python -m unittest discover -s tools/ocr-benchmark -v` | Passou 1/1; não é uma avaliação de CER do OCR. |
| QA-22-05 | Smoke do shim nativo | Fonte mGBA fixada, builds Release locais | `./scripts/build-mgba.ps1 -Configuration Release` | Passou build e CTest `mgba-shim-smoke` 1/1. |
| QA-22-06 | Persistência e migração de backup | SQLite temporário com dados sintéticos | Coberto por `npm run check` / testes storage; `cargo test -p kotobaboy-storage --locked` | Passou 39/39, incluindo restore/schema antigo e leitura perfilada. Não simula queda de energia. |
| QA-22-07 | Áudio, OCR concorrente, acessibilidade e pacote instalado | Desktop físico/instalador; depende de ação manual | Roteiro `docs/qa/KotobaBoy-uso-e-roteiro-de-QA.md` | Pendente do QA manual. PC mutado serve para todos os testes funcionais; confirmação de audibilidade exige saída desmutada. |
| QA-22-08 | CI GitHub do commit corrente | GitHub Actions | CLI `gh` ausente; REST público recebeu rate limit | Não verificado; sem alegação de aprovação remota. Runs anteriores seguem documentados como falhos no build Rust Release. |

## Limites e reversão

Esta revisão EXP-22 atualiza somente evidências e controles documentais; reversão é feita revertendo o commit desta fase, sem tocar dados de usuário. A restauração EXP-20 cria um `.kbbackup` prévio e retorna seu caminho; preserve-o até validar o banco restaurado. EXP-22 não está concluída porque há gates humanos/CI e benchmark pareado por build. Não criar release/tag enquanto esses gates e os requisitos de licença/instalação limpa em EXP-23 estiverem pendentes.

## Revalidação após EXP-21A/EXP-20A — 2026-12-03

- `npm run check`: exit 0. Doctor encontrou toolchain Windows x64 (Node 24.18.0, Rust 1.98.1 MSVC, CMake 3.27.4, Ninja 1.11.1, MSVC/SDK e WebView2); arquitetura 147 arquivos TypeScript, testes arquiteturais 9/9, Prettier, ESLint, Angular 113/113, rustfmt, Clippy e testes do workspace Cargo passaram. Três testes live opcionais foram ignorados por dependerem de serviços/modelos locais.
- `npm run build`: exit 0; Angular production e `cargo build -p kotobaboy-desktop --release --locked` passaram. Alerta existente: `emulator.page.scss` 10,90 KiB contra budget de 8 KiB.
- `services/ocr-worker/.venv/Scripts/python.exe -m unittest discover -s services/ocr-worker/tests -v`: 4/4 passou. `python` simples selecionou Python 3.14 MSYS sem Pillow, e Python 3.12 global também não tinha Pillow; a primeira tentativa falhou. O venv do projeto foi o interpretador apropriado.
- `python -m unittest discover -s tools/ocr-benchmark -v`: fixture sintética passou 1/1; isso não mede CER nem inferência real.
- `git diff --check`: passou antes destas alterações documentais.

EXP-22 permanece **PARCIAL**: esses comandos não substituem QA em WebView instalado, teclado/leitor de tela, confirmação de áudio nesta build, teste de dispositivo desconectado, benchmark pareado, instalação limpa/upgrade, nem CI remoto verde. EXP-23 não pode publicar release enquanto esses gates permanecerem.

## Revalidação após cartão/TTS em fonte de leitura — 2026-12-03

- `npm run check`: exit 0; arquitetura 155 arquivos TypeScript, 9/9 regras, Prettier, ESLint, Angular 120/120, rustfmt, Clippy e workspace Rust. Três integrações live opcionais de OCR/Ollama foram ignoradas por dependerem de ambiente local.
- `npm run build`: exit 0; Angular production e Tauri Release locked passaram. Alerta já conhecido de SCSS: 10,90 KiB para o orçamento de 8 KiB.
- `npm run package`: exit 0; preview NSIS x64 29.40 MiB, SHA-256 `1739300820C2EAFCC68BBE60F9F13B5FB990DEDD7C5449023BDD67085E8DFDDC`, Authenticode `NotSigned`, não instalado/publicado.
- A prova do comando de TTS é teste de UI com serviço controlado; voz audível, instalação limpa, CI remoto e demais gates manuais continuam sem evidência. EXP-22 permanece **PARCIAL**.

## Revalidação após janela companion e geometria — 2026-12-03

- `npm run check`: exit 0; doctor, arquitetura com 154 arquivos TypeScript, 9/9 regras, Prettier, ESLint, Angular 118/118, rustfmt, Clippy e testes do workspace Rust passaram. Três integrações live opcionais foram ignoradas por dependerem de serviços/modelos locais.
- `npm run build`: exit 0; Angular production e `cargo build -p kotobaboy-desktop --release --locked` passaram. O aviso existente de `emulator.page.scss` continua em 10,90 KiB para orçamento de 8 KiB.
- A nova persistência de geometria da janela companion inclui três casos de teste para JSON inválido, clamp de posição e fallback após desconexão de monitor; isso não substitui validação em monitores/DPI reais.
- `git diff --check` passou antes do commit `f249fb0 feat(companion): persist secondary window layout`. Branch local segue sem push por causa do HTTP 403 já observado nesta sessão.
- `npm run package`: exit 0; gerou prévia NSIS x64 de 29.41 MiB, SHA-256 `444115D371E35A2A62DC21E7E3AD76C04BD9667F289C593636782BF78A1BD59C`, Authenticode `NotSigned`. O pacote não foi instalado, enviado nem publicado.

Os gates manuais e CI remoto continuam pendentes, então esta revalidação não altera o status **PARCIAL** nem libera EXP-23.


## Revalidação de tradução local no leitor — 2026-12-03

- `npm run check`: exit 0; doctor, arquitetura 155 arquivos TypeScript/9 testes, Prettier, ESLint, Angular 120/120, rustfmt, Clippy e workspace Rust passaram; três integrações live opcionais de OCR/Ollama foram ignoradas.
- `npm run build`: exit 0; Angular production e Tauri Release locked passaram. O aviso já conhecido do SCSS do emulador permanece em 10,90 KiB/8 KiB.
- `npm run package`: exit 0; NSIS x64 29,49 MiB/30.925.205 bytes, SHA-256 `4C4D56C5C86605EC234DF1BE5F8ED6F9DD9DEAAAF583EE706B0C3722FBC41538`, `NotSigned`, não instalado/publicado.
- Permanecem pendentes o uso em WebView instalada, Ollama real/cancelamento live, acessibilidade, instalação limpa/upgrade, benchmark pareado e CI remoto.


## Revalidação após companion PWA offline — 2026-12-03

- `npm run check`: exit 0; doctor, arquitetura 163 arquivos TypeScript/9 testes, Prettier, ESLint, Angular 128/128, rustfmt, Clippy e workspace Rust passaram. Três integrações live opcionais (OCR/Ollama) foram ignoradas por exigirem serviço/modelo local.
- `npm run package`: exit 0; Angular/Tauri Release e NSIS x64 unsigned 29,47 MiB (30.905.235 bytes), SHA-256 `93F8A9D20E3368F5426E59977A52F80F262F158202FCE1264B127DEB9A4073E2`, `NotSigned`, não instalado/publicado.
- A build web contém service worker/manifest; teste de artefato encontrou 6 recursos pré-carregados, 31 chunks sob demanda e zero data groups. Isto não verifica instalação em Android/iOS, modo avião real, WebView, leitores de tela nem atualização do worker.
- EXP-22 segue PARCIAL por QA móvel/Desktop instalado, acessibilidade, áudio atual, instalação limpa/upgrade, benchmark pareado e CI remoto.

## Revalidação após exportação seletiva de histórico mobile — 2026-12-03

- `npm run check`: exit 0; 169 arquivos TypeScript, arquitetura 9/9, Angular 141/141, lint/formatação, rustfmt, Clippy e testes do workspace Rust passaram. Três integrações live locais (OCR/Ollama) foram ignoradas.
- `npm run package`: exit 0; produziu NSIS x64 unsigned de 29,47 MiB (30.904.378 bytes), SHA-256 `CC7C9A47E6FEF620096B70E599B78C76BF5F1FD7155FA0123A100DA27F72679E`; Authenticode `NotSigned`. Não instalado/publicado.
- `apps/desktop/dist/desktop/browser/ngsw.json` gerado com 6 recursos de shell em prefetch, 31 chunks lazy, 0 data groups e navegação limitada a `/companion-mobile`. Isto comprova configuração/artefato de build, não experiência offline em dispositivo real.
- O pacote inclui exportação explicitamente selecionada de texto de diálogos para a PWA. Suíte mobile/vocabulário/histórico focada passou 19/19; os textos selecionados ficam fora do backup causal de revisão.
- `git diff --check`: exit 0 antes da atualização documental.

EXP-22 continua **PARCIAL**. Permanecem sem evidência desta build: QA visual e de interação desktop/WebView, confirmação auditiva e controles em dispositivo, acessibilidade com leitor de tela/teclado, teste de HTTPS/instalação/mode avião Android/iOS, instalação limpa/upgrade e recuperação real, benchmark pareado por hardware/build e CI remoto verde. As últimas execuções remotas registradas falharam no release Rust e seus logs continuam sem acesso autenticado; este checkpoint local não altera esse estado. EXP-23 permanece BLOQUEADA e nenhum artefato foi instalado ou publicado.

## Revalidação da retomada — build desktop Windows Release — 2026-12-03

O erro reportado (`resource path ..\\..\\..\\target\\third-party-resources doesn't exist`) é reproduzido pela configuração Tauri: `apps/desktop/src-tauri/tauri.conf.json` declara `../../../target/third-party-resources/` como recurso. O workflow agora executa `New-Item -ItemType Directory -Force -Path target/third-party-resources` imediatamente antes de `cargo build -p kotobaboy-desktop --release --locked`, depois do build Angular. Assim, o caminho da raiz existe mesmo quando o Cargo Release standalone roda sem ter ocorrido o empacotamento que normalmente gera os recursos.

Evidência local nesta revisão: `Test-Path target/third-party-resources` retornou True; o workflow foi inspecionado e a etapa está na ordem correta; `npm run check` passou (182 TypeScript, arquitetura 9/9, Angular 164/164 e Rust) e `npm run build` passou incluindo Tauri/Cargo Release locked em Windows x64. O erro inicial de recurso ausente não reapareceu localmente. O ajuste não resolve falhas diferentes que ainda possam aparecer depois do build-script Tauri.

CI remoto continua **não verificado**: nenhum run Actions deste estado/commit foi executado ou observado. Os runs históricos documentados falharam em Cargo Release antes deste diagnóstico; não devem ser descritos como verdes. O próximo run deve confirmar no Actions que o passo `Rust desktop release build` passa. `scripts/smoke-nsis-ci.ps1` exige schema 24 e dimensão `writing`; seu parser PowerShell passou, mas instalação/smoke NSIS não foi executado nesta rodada.

EXP-22 permanece **PARCIAL** pelos gates manuais, benchmark pareado, instalação/upgrade e CI remoto verde pendentes.

## Follow-up pós-push — CI e smoke NSIS do runner (2026-12-04)

GitHub Actions [Windows validation run 47318048867](https://github.com/ErickG123/KotobaBoy/actions/runs/47318048867), SHA `a0dc683dee1a0a66b3053246515e46cdcc6e0ce8`, concluiu com sucesso. A inspeção do job `validate` confirma `Rust desktop release build` concluído com sucesso (release otimizado em 7m30s), seguido por formatação/lint Rust, testes do workspace, import/verificação do banco japonês, geração do pacote e instalação/smoke.

O passo **Install package and smoke-test desktop startup** instalou o NSIS x64 em diretório temporário isolado, iniciou o aplicativo e confirmou recursos legais e `user_version=25`, incluindo `adventure_sessions`, `evidence_exclusion` e dimensão `writing`. O log reporta: instalação NSIS, startup x64, recursos legais e smoke schema v25 aprovados. Isso valida o erro anterior de `target/third-party-resources` nesse workflow/SHA e o smoke automatizado do runner.

Este resultado não cobre upgrade sobre instalação anterior, recuperação de backup em falha real, interação visual local, áudio audível, OCR/WebView sob carga, DPI/múltiplos monitores, acessibilidade ou benchmark pareado. EXP-22 permanece **PARCIAL**; EXP-23 segue bloqueada até os demais gates de instalação, QA, assinatura e revisão legal. O run exibiu também aviso de depreciação do runtime Node 20 nas actions fixadas; não afetou o resultado.

## CI atual — schema v28 e smoke NSIS (2026-12-06)

Após a migration do SQLite v27→v28, duas execuções falharam apenas no smoke de instalação porque `scripts/smoke-nsis-ci.ps1` ainda aguardava schema 27 no polling de startup. O instalador já inicializava schema 28 e a validação subsequente do mesmo script também exigia 28. A condição foi corrigida; PowerShell Parser passou e GitHub Actions Windows `47688272287` passou no SHA `c34c16245e6dad9e99999a09971669b7683bf1f7`, incluindo native mGBA, OCR/Python, Angular, Rust Release, Clippy, testes, pacote NSIS, instalação isolada e startup/schema v28. Isso valida instalação limpa no runner efêmero, mas não upgrade sobre instalação anterior nem QA visual/físico local.

EXP-22 continua **PARCIAL** por QA manual, acessibilidade, confirmação auditiva, benchmark pareado e teste de upgrade. EXP-23 permanece bloqueada por esses gates, assinatura e revisão legal; nenhum release foi publicado.

## Alteração local pós-CI — schema v26 EXP-13 (2026-12-04)

Depois do run, a timeline ganhou eventos de metadados de captura/save/retrocesso e a migration v25→v26. `npm run check` e `npm run build` passaram localmente; o PowerShell do smoke fez parse e agora exige a tabela nova/schema v26. O run 47318048867 é anterior e valida schema v25, portanto esta alteração ainda precisa de CI/smoke remoto após a próxima publicação autorizada. EXP-22 continua **PARCIAL**.
