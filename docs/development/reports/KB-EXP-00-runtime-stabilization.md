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
