# Instruções Locais — Cargo Workspace Crates (`crates/`)

Antes de editar qualquer crate de domínio ou FFI (`emulator-*`, `audio-engine`, `storage`, `ocr-runtime`, `japanese-nlp`, `translation-runtime`), consulte:
- Regras raiz: [AGENTS.md](../AGENTS.md)
- Regras Rust: [.agents/rules/rust.md](../.agents/rules/rust.md)
- Regras Runtime/FFI/IPC/SQLite: [.agents/rules/runtime-and-ffi.md](../.agents/rules/runtime-and-ffi.md)

Restrinja `unsafe` a `crates/emulator-mgba-sys` e `crates/emulator-mgba` com invariantes documentadas. Valide com `npm run rust:fmt`, `npm run rust:clippy` e `npm run rust:test`.
