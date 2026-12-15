# Regras Rust e Cargo Workspace

## Organização de crates e módulos

- O workspace contém `apps/desktop/src-tauri` e os crates em `crates/` (`emulator-contracts`, `emulator-mgba-sys`, `emulator-mgba`, `emulator-runtime`, `audio-engine`, `storage`, `ocr-runtime`, `japanese-nlp`, `translation-runtime`).
- Não crie novos crates apenas para organizar arquivos; prefira módulos internos coesos com fronteira clara.
- Agrupe tipos fortemente relacionados no mesmo módulo; não crie um arquivo por struct nem módulos globais heterogêneos (`common.rs`, `structs.rs`, `enums.rs`, `types.rs`).

## Visibilidade, ownership e erros

- Aplique a menor visibilidade necessária: privado -> `pub(super)` -> `pub(crate)` -> `pub`.
- Não amplie visibilidade nem adicione `clone()` ou `Arc<Mutex<_>>` apenas para contornar encapsulamento ou ownership.
- Não use `unwrap()` ou `expect()` em caminhos recuperáveis de produção; propague erros tipados com `?` e preserve contexto. (`unwrap()`/`expect()` são permitidos em testes e invariantes documentadas).
- Comandos Tauri são pontos de entrada finos que delegam regras de domínio e persistência aos crates/módulos coesos.
