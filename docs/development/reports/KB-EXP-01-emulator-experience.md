# KB-EXP-01 — Experiência de emulação

**Status: PARCIAL / EM ANDAMENTO** · Atualizado em 2026-12-02

## Inventário e decisões

- O runtime já mantém o mGBA numa owner thread e expõe operações tipadas para pausa, reset, estados, SRAM e áudio. A experiência existente já tinha controles básicos, pixel-perfect, gamepad polling e persistência de bindings globais.
- O adapter de vídeo não altera o snapshot original: filtros novos ficam no CSS do stage. Assim OCR e captura PNG leem os pixels brutos do canvas.
- O adapter mGBA não expõe mixer por canal; não foi criada UI que anuncie essa capacidade.
- O gate EXP-00 permanece parcial quanto ao QA de controles, desconexão de dispositivo e responsividade visual. O usuário confirmou áudio audível nos testes; o teste live de 15 minutos passou. Segui o pedido explícito do usuário de continuar as modificações e deixar o QA manual para depois, sem declarar o gate aprovado.

## Implementação concluída nesta etapa

| Requisito | Implementação | Evidência |
|---|---|---|
| Velocidade variável baseada no timing nativo do console | Contrato `SpeedMode` e agenda de frames calculada a partir de `MgbaCore::frame_period`; 0,5×, 1×, 2× e 4×. CPAL silencia em velocidades diferentes de 1× e limpa áudio obsoleto. | Testes `speed_modes_are_explicit_and_bounded`, `speed_modes_adjust_frame_period_without_changing_the_base_clock` e `non_normal_speed_mutes_output_without_changing_user_mute_preference`. |
| Avanço de um quadro | Comando Tauri e runtime aceitam frame advance apenas pausado; atualizam snapshot/seqüência e limpam áudio. | `frame_advance_requires_pause_and_advances_exactly_one_frame`. |
| Rewind | Buffer circular opt-in; snapshot a cada 60 frames, 30 s/64 MiB por padrão, limites validados; ao voltar descarta futuro, restaura estado, pausa, limpa áudio/canvas e invalida sessão OCR. mGBA serializa na owner thread apenas quando habilitado. | `rewind_buffer_is_memory_bounded_and_discards_the_future_when_branching`, `rewind_policy_rejects_unbounded_or_unusable_limits`, `rewind_restores_an_older_snapshot_and_branches_while_paused`. |
| Atalhos seguros | Ctrl+Shift+P pausa/retoma, Ctrl+Shift+S salva estado, Ctrl+Shift+L carrega estado; campos editáveis e captura de rebind mantêm prioridade. O blur anterior já libera teclas pressionadas. | Typecheck/lint Angular; confirmar interação no QA manual. |
| Perfis de gamepad | Perfis locais por hash da ROM e ID do dispositivo; bindings de botao/eixo e deadzone; captura guiada de botao/eixo, deteccao de movimento e troca de conflitos; Escape cancela captura. | Testes Angular de mapeamento calibrado, conflito de eixos e persistencia do perfil. Confirmacao com gamepad fisico permanece pendente. |
| Filtros | Suavização, LCD, CRT e aparência DMG via CSS no stage. A captura e OCR usam o canvas sem os filtros. | Build Angular; QA visual ainda pendente. “DMG” é apresentação CSS, não paleta do mGBA. |
| Capturas | Galeria persistida em IndexedDB por hash da ROM, ordenação recente/antiga, exclusão com confirmação, thumbnails locais, export PNG e limite de 100 itens por jogo. Capturas usam o canvas bruto; URLs temporárias são revogadas ao recarregar ou fechar. | Build Angular, lint e arquitetura passaram. O fluxo real do IndexedDB/visual ainda aguarda QA desktop. |
| Proteção dos dados de cartucho e estado rápido | Escrita em arquivo temporário, rotação de backups (`.bak1` a `.bak3` para SRAM, dois para estados) e tentativa de restauração do arquivo anterior se a substituição falhar. | Teste `save_writes_replace_current_file_and_rotate_recoverable_backups`; workspace Rust passou. |
| Quick resume e slots | Quick resume opt-in verifica hash SHA-256, schema KBST2 e tag mGBA `mgba-0.10.5` e pede confirmação. O carregamento manual aceita KBST1 legado. Existem cinco slots por ROM com nome padrão, data, miniatura PNG local, confirmação ao sobrescrever/carregar e caminhos controlados. | `save_state_schema_checks_rom_and_pinned_core_and_allows_legacy_manual_load` valida schema/hash/core e fallback legado; `save_slot_paths_accept_only_fixed_ids_and_local_state_file_names` valida IDs e traversal. Fluxo visual/arquivos exige QA desktop. |
| Export/import de estado | Diálogo nativo restrito a `.kbst`; importação valida hash, tag do core e tamanho antes de carregar e pede confirmação na UI. Export grava arquivo via temporário com restauração ao falhar. | `export_replaces_existing_file_without_leaving_temp_or_backup_files` valida substituição; validadores de schema cobrem formato. Fluxo real de diálogo e arquivos requer QA. |

## Lacunas obrigatórias

- Edição de nomes de slots e calibração avançada de eixos além da zona morta ainda não implementadas. Captura guiada de botão e troca automática em conflitos estão no código; validação com gamepad físico e indicador de desconexão permanecem pendentes.
- Galeria tem limite de 100 itens por ROM; a quota total entre múltiplas ROMs ainda depende do limite do navegador/WebView.
- QA visual/auditivo completo de controles, troca/fechamento de ROM, responsividade e filtros deve ser realizado pelo usuário após a implementação.

## Arquivos alterados

- Contratos/runtime/áudio: `crates/emulator-contracts/src/lib.rs`, `crates/emulator-runtime/src/lib.rs`, `crates/audio-engine/src/lib.rs`.
- Tauri: `apps/desktop/src-tauri/src/commands/emulator.rs`, `apps/desktop/src-tauri/src/main.rs`.
- Frontend: `apps/desktop/src/app/features/emulator/emulator.page.ts`, `.html`, `.scss`; `apps/desktop/src/app/core/utils/input-mapping.ts` e testes; modelos/serviços de perfil e screenshot; ícone de câmera; preferências de velocidade/filtro/deadzone.
- EXP-00 runtime/OCR/fixture/worker e documentos relacionados estão enumerados no relatório KB-EXP-00 e na seção de retomada de `PENDENCIAS.md`.

## Validações desta etapa

| Comando/cenário | Resultado |
|---|---|
| `cargo fmt --all -- --check` | PASS após executar `cargo fmt --all`. |
| `cargo clippy --workspace --all-targets --locked -- -D warnings` | PASS. Uma primeira execução detectou a assinatura com argumentos demais após a inclusão da velocidade; campos foram agrupados em `FrameSchedule` e a execução repetida passou. |
| `cargo test --workspace --locked` (via `npm run check`) | PASS no estado final; 57 testes Rust, 3 integracoes opcionais ignoradas. |
| `npm test -- --watch=false` | PASS; 25 testes Angular. |
| `npm run lint` / `npm run format:check` | PASS no estado final. |
| `npm run check:architecture` / `npm run test:architecture` | PASS; 40 arquivos TypeScript e 9/9 testes arquiteturais. |
| `python -m unittest discover -s services/ocr-worker/tests` | PASS; 3/3. |
| `npm run build` | PASS apos import/export, galeria e captura de eixo; Angular production e Tauri release locked. |
| `npm run check` | PASS; Doctor (0 requisitos obrigatorios ausentes), arquitetura (40 arquivos/9 testes), Prettier, ESLint, 25 testes Angular, rustfmt, Clippy e 57 testes Rust; 3 integracoes Rust opcionais ignoradas. |
| `scripts/measure-live-ocr.ps1` | PASS; sessão de 15 min, 52.614 frames/58,46 FPS; cold OCR 9,399 ms, warm 524 ms, 24.711 descartes, 1.140.469 underruns, fila final 2.588/16.384. Pico agregado cargo/teste/Python 822,3 MiB; CPU agregado 71,61 s. O usuário confirmou som audível nos testes. Este cenário não valida os novos controles da UI nem a galeria. |

## Limitações, rollback e próximos passos

Não foi executado CI remoto nem inspeção visual do desktop. Edição de nomes de slots e calibração avançada de eixos ainda não existem. O rollback desta fase deve remover apenas os arquivos de EXP-01 listados acima e preservar alterações independentes do gate EXP-00; não há migração SQLite. Antes de concluir EXP-01, validar no desktop import/export, quick resume, miniaturas de slots, IndexedDB, rewind, atalhos e controles reais; executar workspace completo e build final após as últimas alterações.

## Revalidação — nomes de save slots locais — 2026-12-03

A lista de cinco slots agora permite editar nome local (1–40 caracteres, Unicode e sem controles) sem recriar o estado ou a miniatura. A mudança usa novo comando tipado `rename_state_slot`, vinculado à ROM ativa; o Rust valida ID, nome, hash/metadata e caminho do state file. Se o metadado primário foi interrompido, a operação recupera a cópia válida `.bak1` antes de persistir a renomeação; a escrita continua atômica com backup. Salvar/carregar ficam desabilitados durante a edição. O campo tem rótulo, foco/seleção ao abrir e Enter/Escape para salvar/cancelar.

Evidência observada:

- Helper de nome Angular: 2/2 testes (trim, contagem por codepoint, vazio, limite e caracteres de controle).
- `cargo test -p kotobaboy-desktop --locked slot -- --nocapture`: 4/4; `cargo test -p kotobaboy-desktop --locked renaming -- --nocapture`: 2/2. Cobrem nome inválido, atualização de metadado sem modificar state/thumbnail e recuperação do backup após metadado principal interrompido.
- `npm run check`: passou (171 arquivos TypeScript, arquitetura 9/9, Angular 143/143, lint/formato, rustfmt, Clippy e testes Rust do workspace; 3 integrações live opcionais ignoradas).
- `npm run package`: passou; preview NSIS x64 29,47 MiB (30.897.684 bytes), SHA-256 `05757880C3C9C8DAA0FFE9530DDDF4DB7B25565114E416702238E6A4DDE0861A`, Authenticode `NotSigned`, não instalado/publicado. O aviso SCSS do emulador aumentou para 11,00 KiB contra budget 8 KiB.
- `git diff --check` passou. Sem migração de banco. QA de persistência visual no app instalado, troca de ROM e teclado permanece pendente; EXP-01 segue PARCIAL também por calibração avançada de eixos e gates do EXP-00.

## Calibração avançada de eixos (2026-12-03)

O painel **Controles** agora calibra eixos com amostragem pelo loop existente de leitura do gamepad. A coleta guarda no máximo 120 vetores neutros de até 16 eixos por um segundo, calcula a mediana de cada centro e mede mínimo/máximo pelos seis segundos seguintes. Só persiste eixo com deslocamento válido para os dois extremos (mínimo 0,25), em faixas assimétricas limitadas a [-1, 1]. A normalização usa a faixa de cada direção antes da zona morta. Dados são locais e continuam isolados pela chave da ROM e ID do controle; perfis antigos carregam sem calibração.

A calibração suprime os comandos do gamepad enviados ao jogo. Pode ser cancelada pelo botão ou é interrompida por perda de foco, desconexão/troca de controle e troca de ROM. A UI informa a etapa e o resultado; calibração incompleta não substitui valores existentes.

Evidência observada:

- Testes Angular do mapeamento e serviço de perfil cobrem mediana, eixos que não percorreram os dois extremos, faixa assimétrica, persistência e rejeição de valores inválidos.
- `npm run check`: aprovado após esta alteração; arquitetura 172 TypeScript/9 testes, lint/formato e Angular 146/146. A suíte Rust do workspace passou com 114 testes; 3 integrações live OCR/Ollama foram ignoradas por dependerem de serviços/modelos locais.
- `npm run package`: aprovado; preview NSIS x64 com 30.893.573 bytes (29,46 MiB), SHA-256 `A706B45A75BC7F562E778870D97BFA6BD147A5FA6DB62D4F60C9E49CA38B930D`, Authenticode `NotSigned`, não instalado/publicado. O build Angular avisou que o SCSS do emulador mede 11,16 KiB contra budget de 8 KiB.
- `git diff --check` passou. O cálculo e o fluxo do loop têm cobertura automatizada, mas gamepad físico, estabilidade do centro, alcance dos eixos e inspeção visual na aplicação instalada ainda não foram testados. EXP-01 segue PARCIAL, assim como o gate EXP-00.
