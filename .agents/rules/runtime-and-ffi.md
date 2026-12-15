# Regras de Runtime, FFI, Áudio, OCR, Tauri IPC e SQLite

## FFI e mGBA

- Restrinja `unsafe` ao adapter FFI (`crates/emulator-mgba-sys` e `crates/emulator-mgba`), documentando invariantes, ownership, lifetimes e thread safety.
- Preserve a ABI v4 do shim mGBA; qualquer alteração de ABI exige atualização coordenada de C, Rust, testes FFI e documentação.

## Thread de emulação, áudio e OCR

- Nunca execute OCR, tradução, persistência SQLite, encoding de vídeo ou I/O bloqueante na thread do mGBA.
- Copie o framebuffer para um snapshot próprio e libere o core antes de processar OCR; associe resultados à geração da sessão (`activeRomSession`) para descartar resultados obsoletos após troca/reset/fechamento de ROM.
- Comandos Tauri de inferência são assíncronos e movem trabalho bloqueante para `spawn_blocking` / worker limitado; não mantenha locks durante inferência ou I/O.
- O callback de áudio apenas consome PCM do ring buffer SPSC limitado; proibido IPC, alocações recorrentes, banco, OCR ou locks evitáveis no callback.
- Configure o mGBA com volume de origem não silencioso; volume e mute do usuário pertencem à saída CPAL/Web Audio. Samples produzidos não provam reprodução audível.

## Tauri IPC e SQLite

- Centralize chamadas `invoke()`/`listen()` no `TauriBridgeService` ou adapters de feature; sempre tipifique contratos e libere listeners.
- Nunca altere migrations SQLite já distribuídas; evolua o schema (atual v31) apenas com novas migrations testadas para upgrade, integridade referencial e backup pré-restore.
