# KB-EXP-00 — Estabilização e inventário do runtime

- **Status:** PARCIAL
- **Data:** 2026-12-02
- **Ambiente:** Windows x64; Rust 1.98.1 MSVC; Node 24.18.0; Python 3.12; mGBA 0.10.5.
- **Git inicial:** `main` em `342b093`; os materiais de expansão foram movidos para `docs/roadmap/expansao/` sem descartar conteúdo. Alterações de implementação e documentação deste relatório permanecem locais e sem commit.

## Diagnóstico e arquitetura observada

- O mGBA roda em thread dedicada de `emulator-runtime`; comandos usam fila limitada e o core controla o timing. Frames e áudio são copiados para fora do core.
- O caminho de áudio é APU mGBA → C ABI → PCM estéreo intercalado a 96 kHz → fila Rust limitada → pacote binário Tauri → Web Audio no frontend. Ainda não há backend nativo CPAL nem métricas do dispositivo físico.
- A causa do silêncio na origem foi o volume do mGBA zerado na configuração inicial do shim. O shim agora define volume `0x100` e desativa mute antes de carregar configuração externa. Uma fixture homebrew e CTest confirmam produção PCM não silenciosa, mas isso não comprova reprodução audível no dispositivo.
- OCR já utiliza processo Python persistente, modelo Manga OCR carregado uma vez, protocolo JSON Lines, streams separados e drenados, timeout e cancelamento. O travamento vinha do comando Tauri síncrono que esperava a inferência.
- OCR agora executa fora da thread principal Tauri por `spawn_blocking`, usando snapshot PNG copiado. Uma reserva single-flight é obtida antes do agendamento, portanto cliques adicionais são recusados antes de criar tarefas bloqueantes ilimitadas.
- A identidade da sessão Angular tem geração além do hash da ROM. Reabrir a mesma ROM, resetar ou carregar save state invalida resultados pendentes. A retomada automática após OCR respeita uma pausa manual solicitada durante a inferência.

## Alterações desta continuação

- `OcrRuntime::reserve` e `recognize_png_reserved` limitam concorrência antes da criação de tarefas; teste valida reserva única entre clones e liberação ao descartar.
- Comando Tauri reserva slot antes de copiar/agendar o OCR.
- `AppStateService` expõe geração da sessão; páginas de Home, Library e Emulator atualizam a identidade por um método comum.
- `EmulatorPage` descarta resposta de OCR obsoleta após troca/reabertura de ROM, reset ou load state, e não sobrescreve intenção manual de pausa.
- Teste Angular cobre a geração para reabertura da mesma ROM e invalidação.
- O teste live ignorado por padrão foi ampliado: usa modelo Manga OCR real em CPU enquanto a fixture GB homebrew continua emulada; envia input, observa avanço de frames e drena samples não silenciosos; depois verifica cancelamento de uma inferência ativa.

## Evidências e validações

Instrumentação adicional do caminho PCM foi implementada: o contrato/runtime reporta taxa, canais, frames produzidos, frames drenados da fila pela leitura Tauri, amostras não silenciosas, frames descartados por fila cheia e ocupação/capacidade da fila. Configurações consulta esses valores a cada segundo enquanto está aberta. Os dados são locais e limitados ao percurso do core até o comando de leitura; não incluem callback ou dispositivo físico.

O worker reporta PyTorch com 10 threads intra-op, 10 inter-op e 12 CPUs lógicas disponíveis nesta máquina. Uma execução live excedeu o timeout de 90 s depois do worker anunciar o modelo pronto; outras execuções seguintes concluíram. O teste não fixa threads do PyTorch: isso requer benchmark pareado em carga comparável antes de adotar um limite.

| Comando/cenário | Resultado |
|---|---|
| `npm run check:architecture` | PASS; 33 arquivos TypeScript |
| `npm run test:architecture` | PASS; 9/9 regras, incluindo AST de interfaces, inline HTML/estilos, imports e ciclos |
| `npm run lint` | PASS |
| `npm test -- --watch=false` | PASS; 21/21 testes Angular, incluindo pacote PCM via Web Audio, volume, mute, pause e ausência de reabertura do transporte |
| `cargo fmt --all -- --check` | PASS |
| `cargo check -p kotobaboy-desktop --locked` | PASS |
| `cargo clippy --workspace --all-targets --locked -- -D warnings` | PASS |
| `cargo test --workspace --locked` | PASS; 41 testes passaram; 3 testes de integração opcionais ignorados |
| Diagnóstico PCM | PASS; Rust verifica valores e limite da fila em idle; o teste live confirma produção, drenagem real pelo runtime e ocupação dentro da capacidade |
| `cargo test -p kotobaboy-ocr-runtime --test live_cancellation --locked -- --ignored --nocapture` | PASS em execuções live repetidas; Manga OCR real retornou texto não vazio para fixture japonesa enquanto mGBA avançava e input/PCM eram drenados. Última execução amostrada via `scripts/measure-live-ocr.ps1`: OCR cold 6,363 s, 379 frames/6,36 s (59,55 FPS); warm 365 ms/21 frames; 644.437 PCM frames produzidos, 641.156 drenados, zero descartados; fila 3.281/32.768; 137.406 samples i16 não silenciosos. Working set agregado cargo/teste/Python atingiu 819,3 MiB; CPU acumulada agregada 18,14 s em 42 amostras de 150 ms. Sem baseline pareado. |
| `./scripts/build-mgba.ps1 -Configuration Release` | PASS em execução anterior; compilação nativa e CTest 1/1 confirmaram PCM não silencioso |
| `npm run build` | PASS; bundle Angular production e build release Tauri locked concluídos (1 min 07 s na etapa Rust release) |
| `npm run format:check` | PASS após aplicar Prettier aos dois arquivos de frontend sinalizados (`app.spec.ts` e `emulator.page.ts`) |
| Testes Python do worker OCR | PASS; 3/3 quando executados fora do sandbox, pois o sandbox bloqueou criação de fixtures temporárias no primeiro intento |
| Reprodução física/audível no dispositivo | NOT MEASURED; exige validação auditiva no desktop e não foi comprovada pela saída PCM do core |
| Frame time, underruns, CPU/RSS comparativos, sessão prolongada e inspeção visual | NOT MEASURED. CPU/RSS acima são amostras desta máquina sem baseline pareado; uma execução anterior excedeu 90 s após o worker reportar o modelo carregado, enquanto execuções posteriores passaram. Isso evidencia variação relevante sob carga; o teste de timeout agora cancela e encerra a thread antes de falhar. |

## Arquivos alterados nesta continuacao

- OCR/Rust: `crates/ocr-runtime/src/lib.rs`, `crates/ocr-runtime/Cargo.toml`, `crates/ocr-runtime/tests/live_cancellation.rs`, `apps/desktop/src-tauri/src/commands/ocr.rs`, `Cargo.lock`.
- Medição: `scripts/measure-live-ocr.ps1` compila o teste antes da amostragem, registra o processo cargo/teste/Python a cada 150 ms e guarda logs sob `target/`.
- Sessão/Angular: `apps/desktop/src/app/core/services/app-state.service.ts`, `apps/desktop/src/app/core/models/audio-diagnostics.model.ts`, `apps/desktop/src/app/features/emulator/emulator.page.ts`, `apps/desktop/src/app/features/home/home.page.ts`, `apps/desktop/src/app/features/library/library.page.ts`, `apps/desktop/src/app/features/settings/settings.page.ts`, `apps/desktop/src/app/features/settings/settings.page.html`, `apps/desktop/src/app/app.spec.ts`.
- Telemetria/contratos: `crates/emulator-contracts/src/lib.rs`, `crates/emulator-runtime/src/lib.rs`, `apps/desktop/src-tauri/src/commands/emulator.rs`, `apps/desktop/src-tauri/src/main.rs`.
- Documentacao: `docs/architecture/code-organization.md`, `docs/architecture/overview.md`, `docs/development/status.md`, `docs/roadmap/expansao/STATUS-EXECUCAO.md` e materiais do pacote em `docs/roadmap/expansao/`.

## Critérios ainda pendentes e gate

EXP-00 continua **PARCIAL**. A concorrência live de OCR com emulação foi demonstrada no teste de runtime, mas ainda falta validar o desktop/Web Audio enquanto OCR está ativo e confirmar saída física, controles de volume/mute/pausa e comportamento real do dispositivo. Também faltam métricas comparáveis de FPS/frame time, underruns, CPU/RSS, sessão prolongada e inspeção visual. O pipe nativo de Computer Use falhou em tentativas anteriores; esta limitação não é evidência de funcionamento ou falha visual.

O teste live demonstra avanço do core, resposta ao comando de input e produção/consumo pela fila Rust durante OCR; não comprova audibilidade, consumo efetivo pelo callback Web Audio, estabilidade da interface desktop, nem tratamento de desconexão do dispositivo. O backend permanece Web Audio via IPC, sem CPAL.

EXP-01..EXP-23 e complementares seguem não iniciadas porque os prompts de expansão exigem liberação sequencial após o gate EXP-00. A matriz integral está em `docs/roadmap/expansao/MATRIZ-RASTREABILIDADE.md`; os demais requisitos ainda não foram auditados e não devem ser interpretados como implementados ou ausentes.

## Atualização após adoção de saída nativa CPAL — 2026-12-02

As seções acima registram a investigação e as medições feitas quando o transporte era Web Audio via Tauri IPC. A implementação atual foi alterada nesta continuação: o workspace contém `crates/audio-engine`, usa CPAL e ringbuf SPSC, remove o transporte de PCM pelo IPC e fornece comandos Tauri apenas para volume/mute e diagnósticos. O callback faz resampling da taxa do core para a taxa default do dispositivo, downmix mono ou saída estéreo/multicanal básica, e lê controle de ganho/mute por atomics. Pause desativa a saída e solicita flush; reset, load state e troca de ROM também solicitam flush. A fila tem capacidade fixa de 16.384 frames.

Validações desta implementação atual: `cargo check --workspace --locked` PASS; `cargo test --workspace --locked` PASS (44 passaram, 3 integrações opcionais ignoradas); testes do crate `audio-engine` 3/3 PASS; `cargo fmt --all -- --check` PASS; Angular 21/21 PASS; ESLint PASS; arquitetura 33 arquivos PASS; testes arquiteturais 9/9 PASS. `cargo clippy --workspace --all-targets --locked -- -D warnings` FAIL por `clippy::chunks_exact_to_as_chunks` em `crates/audio-engine/src/lib.rs`. `npm run format:check` FAIL somente em `apps/desktop/src/app/features/settings/settings.page.html`. O bundle Angular do `npm run build` foi gerado, mas a etapa `cargo build -p kotobaboy-desktop --release --locked` foi interrompida a pedido antes da conclusão.

O teste live de OCR/emulação não foi repetido após a migração para CPAL. Os valores de FPS/CPU/RSS e PCM medidos anteriormente continuam como histórico da versão Web Audio e não são uma medição da saída CPAL. Ainda faltam confirmação auditiva, dispositivo real, controles no desktop, falha/desconexão de dispositivo, OCR visual concorrente, sessão prolongada, baseline pareado e CI remoto. Portanto, EXP-00 continua **PARCIAL** e as fases dependentes continuam bloqueadas pelo gate descrito no pacote.

## Rollback

Reverter somente as alterações desta fase nos arquivos de implementação listados no diff, preservando regressões úteis se outra solução substituir a atual. Os documentos do pacote podem ser movidos de volta apenas se isso for solicitado; prompts e matriz foram preservados. Não há migração de banco nesta fase.

## Retomada e evidências após CPAL — 2026-12-02

**Status: PARCIAL; gate das fases dependentes continua fechado.** Esta seção é a evidência mais recente e substitui os resultados de validação da interrupção anterior. As descrições de Web Audio acima são históricas.

### Causa raiz e correções

- O primeiro teste live após CPAL terminou OCR frio, mas encontrou zero amostras não silenciosas. A fixture homebrew usava envelope de volume decrescente (`NR12=0xF3`), que expirava enquanto o modelo Manga OCR carregava. Alterada para tom sustentado (`NR12=0xF0`) em `tools/fixtures/create_homebrew.py`; hash SHA-256 atual `2f01bd008d10af3c6336fe0d5861d85afb3606456a79beb68d5b8a2bbcee3d5e`.
- A tentativa live seguinte passou OCR e callback de áudio, mas reproduziu uma corrida no cancelamento: `recognize_png_reserved` lia a geração de cancelamento após gravar e sincronizar a imagem temporária. A geração agora é capturada no início da operação, antes de qualquer preparação de arquivo, em `crates/ocr-runtime/src/lib.rs`.
- O lint Clippy apontou `chunks_exact` com tamanho constante em `crates/audio-engine/src/lib.rs`; substituído por `as_chunks`, mantendo a semântica de ignorar amostras incompletas.
- Prettier apontou somente `apps/desktop/src/app/features/settings/settings.page.html`; arquivo formatado.
- Adicionado teste `runtime_produces_non_silent_audio_from_homebrew_fixture` em `crates/emulator-runtime/src/lib.rs` para garantir amostras não silenciosas pelo runtime, sem depender do tempo de inicialização do OCR.

### Validações desta retomada

| Comando/cenário | Resultado |
|---|---|
| `cargo clippy --workspace --all-targets --locked -- -D warnings` | PASS após a correção `as_chunks` |
| `cargo fmt --all -- --check` | PASS |
| `npm run format:check` | PASS |
| `npm run lint` | PASS |
| `npm run check:architecture` / `npm run test:architecture` | PASS; 33 arquivos / 9 de 9 |
| `npm test -- --watch=false` | PASS; 21 de 21 |
| `cargo test --workspace --locked` | PASS; 45 passaram, 3 integrações opcionais ignoradas |
| `.\\services\\ocr-worker\\.venv\\Scripts\\python.exe -m unittest discover -s services/ocr-worker/tests -v` | PASS; 3 de 3 |
| `scripts/build-mgba.ps1 -Configuration Release` | PASS; CTest 1 de 1 com PCM não silencioso da fixture sustentada |
| `npm run build` | PASS; Angular production e Tauri Release locked |
| `scripts/measure-live-ocr.ps1` | PASS; Manga OCR real cold 6.162 s e warm 281 ms durante avanço do emulador; 363 frames em 6.16 s (58.90 FPS), 583,312 frames PCM, 296,736 frames consumidos pelo callback, 1,166,576 amostras não silenciosas, 0 descartes, 5,119 underruns, fila 2,128/16,384 e pico amostrado de 823.2 MiB para cargo/teste/Python. O teste confirmou 16 frames durante OCR warm e cancelamento real do pedido seguinte. |

O callback CPAL ativo e seus contadores não provam que uma pessoa ouviu som. Os 5,119 underruns são contadores de frames de saída sem dados prontos durante a medição; não equivalem a frames descartados, que ficaram em zero. O working set é do conjunto cargo/teste/Python, não apenas do app. Os 58.90 FPS foram medidos em execução live, mas não há baseline pareado coletado sob as mesmas condições.

### Pendências e desbloqueio

- Confirmação auditiva e leitura do diagnóstico do dispositivo no desktop, incluindo nome/estado/taxa/canais do dispositivo e erros reais.
- Teste manual de volume, mute, pause/resume, reset, load state, troca/fechamento de ROM, indisponibilidade/desconexão do dispositivo e 15 minutos de sessão.
- Inspeção visual do desktop e da responsividade durante OCR. Computer Use falhou duas vezes ao conectar ao pipe nativo; nenhuma evidência visual foi inventada.
- Baseline/final pareado para FPS, frame time, CPU/RSS e OCR cold/warm; execução remota GitHub Actions.

Solicitação manual preparada: abrir `tests/fixtures/generated/kotobaboy-homebrew-audio.gb` no desktop, confirmar som audível e testar os controles listados acima; durante OCR real, confirmar janela/vídeo/controles responsivos. EXP-01 e fases dependentes não foram iniciadas.

Rollback seguro: reverter apenas os cinco arquivos de implementação/teste desta retomada (`crates/audio-engine/src/lib.rs`, `crates/emulator-runtime/src/lib.rs`, `crates/ocr-runtime/src/lib.rs`, `crates/ocr-runtime/tests/live_cancellation.rs`, `tools/fixtures/create_homebrew.py`) e manter ou substituir a formatação do template em commit próprio, se necessário. As fixtures geradas e os logs vivem em caminhos ignorados/`target`; não foram adicionados ao Git. Nenhum commit ou push foi feito porque o gate EXP-00 segue parcial.

## Sessão prolongada e validação corrente — 2026-12-02

A confirmação manual solicitada foi recebida: o usuário informou que há áudio audível nos testes executados. O PC pode permanecer mutado nos testes seguintes de compilação/estabilidade; isso não invalida o que já foi ouvido nem transforma contadores PCM em prova auditiva.

`scripts/measure-live-ocr.ps1` concluiu a sessão de 15 minutos. Manga OCR frio levou 9.399 ms; o pedido morno levou 524 ms, com cancelamento real do pedido seguinte. Durante os 15 minutos o mGBA avançou 52.614 quadros (58,46 FPS), produziu 171.003.514 amostras não silenciosas e o callback consumiu 43.693.056 quadros de saída. Houve 24.711 descartes e 1.140.469 underruns; a ocupação final foi 2.588/16.384 quadros. O pico agregado amostrado de working set cargo/teste/Python foi 822,3 MiB e CPU acumulada agregada 71,61 s. O teste passou com a tolerância de descartes/underruns abaixo de 5%; esses contadores não foram zero. Não há baseline pareado nas mesmas condições.

Validações reexecutadas após as mudanças de EXP-01: Rust workspace 56 testes PASS/3 integrações opcionais ignoradas; Clippy e rustfmt PASS; Angular 24 testes, lint, Prettier, arquitetura em 40 arquivos e testes arquiteturais 9/9 PASS; Python 3/3 PASS; build Angular production e Tauri Release PASS. As métricas representam teste local em dispositivo de saída real e o usuário confirmou que ouviu; não substituem a validação manual de pause/mute/volume/troca de ROM, desconexão do dispositivo ou OCR concorrente visto na janela.

EXP-00 continua PARCIAL até o QA de controles/dispositivo, responsividade visual durante OCR e baseline comparável. O usuário pediu para concentrar o QA manual depois das modificações, por isso EXP-01 foi iniciada sob essa orientação sem declarar o gate EXP-00 aprovado. O estado restante e o checklist final estão em `docs/roadmap/expansao/PENDENCIAS.md`.
