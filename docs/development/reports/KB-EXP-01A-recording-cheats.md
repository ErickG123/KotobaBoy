# KB-EXP-01A — Gravação de vídeo e cheats

**Status: PARCIAL** · Atualizado em 2026-12-02

## Implementado

- Gravação opt-in de WebM local a partir do canvas do emulador, com escolha de destino, detecção de suporte a WebM, limite de 15–60 s, 16–64 MiB, 15/30/60 FPS e 1/2/4 Mbps. A captura é somente vídeo: não captura áudio do jogo, microfone ou desktop. O arquivo anterior é preservado em backup rotativo durante a finalização; cancelamento, limite, falha do encoder e desligamento removem temporários.
- Formatos de cheats do mGBA para GB/GBC/GBA, validados contra o console ativo; perfis locais por SHA-256; CRUD e pacotes `.kbc` versionados, limitados a 128 códigos e 64 KiB. Ativar códigos exige confirmação e faz backup da SRAM antes da primeira ativação da sessão. Sessões ficam sinalizadas como modificadas.
- O shim FFI usa ABI 3 e constrói todos os conjuntos antes de substituir os existentes. Um perfil não compatível ou um código inválido não altera silenciosamente o conjunto ativo.

## Evidência

- `npm run check`: passou; arquitetura 55 arquivos/9 testes, lint/format, Angular 34 testes e workspace Rust (64 testes passaram; 3 integrações locais ignoradas).
- `npm run build`: passou, incluindo Angular production e Tauri Release locked. O build reporta aviso de orçamento de SCSS no `emulator.page.scss` (9,64 KiB frente ao limite de 8 KiB).
- `powershell -NoProfile -File scripts/build-mgba.ps1 -Configuration Release`: CTest 1/1 passou após a alteração de ABI do shim.
- `python -m unittest discover -s services/ocr-worker/tests -v`: 3/3 passou; sem mudanças no worker nesta fase.
- Testes reais mGBA verificam parsing/aplicação de formatos compatíveis, rejeição de formato/código inválido e estado de sessão modificada. Ainda não demonstram efeito de gameplay de um cheat em fixture.

## Limites e próximos passos

- O prompt pede áudio de jogo opcional separado de TTS, timestamps/sincronização A/V, resolução configurável, descarte contabilizado, reprodução real e teste de marcador. A implementação disponível grava vídeo sem áudio; não há muxer A/V integrado. Não reivindicar esses itens.
- Falta teste manual do WebView/arquivo reproduzível, mudança/fechamento de ROM durante gravação e execução de cheat com resultado esperado. O QA visual e auditivo foi adiado pelo usuário para o fim.
- EXP-00 e EXP-01 continuam parciais; não marcar esta fase concluída nem publicar um release com base somente nos testes de código.

## Reversão

Reverter em conjunto os arquivos da gravação e cheats da feature Emulator, os quatro comandos Tauri de vídeo e os comandos/contratos de cheats, o ABI 3 do shim mGBA e os registros de capability. Não remover arquivos de ROM, saves ou capturas do usuário.

## Auditoria de retomada — áudio da gravação (2026-12-03)

O requisito de captura A/V continua bloqueado no desenho atual. A gravação web cria `canvas.captureStream(frameRate)` e inicializa `MediaRecorder` somente com essa faixa de vídeo; `RecordingOptions.audioCapture` é tipado como `false`. Os comandos Tauri recebem apenas chunks WebM já codificados pelo navegador. Separadamente, o worker do runtime lê PCM do mGBA e chama `AudioEngine::push_i16`, que alimenta a saída CPAL; não há tap de gravação, timestamp compartilhado com frames, fila de captura nem muxer no caminho existente.

Não foi adicionada captura de desktop/microfone nem um segundo transporte contínuo de PCM pela IPC. Para cumprir o prompt será necessário projetar e validar um tap PCM limitado e não bloqueante no worker do runtime, carimbos de tempo ligados à sessão/frame e uma estratégia de mux A/V com encoder cuja disponibilidade/licença seja verificável. O callback CPAL permanece dedicado à saída e não é um ponto seguro para esse trabalho.

O pacote atual também não comprova vídeo reproduzível em WebView instalada, marcador A/V ou efeito de cheat em gameplay autorizado. Cheats já validam formatos e usam APIs reais do mGBA, mas o relatório anterior registra ausência de fixture com resultado esperado. EXP-01A permanece PARCIAL; nenhuma nova capacidade A/V é reivindicada nesta auditoria.
