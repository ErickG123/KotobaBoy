---
name: rust-runtime
description: Implementar ou refatorar crates Rust, comandos Tauri, migrations SQLite, pipeline de áudio/OCR ou integração FFI no KotobaBoy.
---

# Skill: Rust, Tauri IPC e Runtime Nativo

## Quando usar
- Ao alterar `apps/desktop/src-tauri/` ou qualquer crate em `crates/`.

## Regras obrigatórias
- Leia `.agents/rules/rust.md` e `.agents/rules/runtime-and-ffi.md` antes de editar.

## Processo
1. Delegue regras de domínio e persistência dos comandos Tauri para crates/módulos coesos.
2. Proteja a thread do mGBA e o callback de áudio contra I/O bloqueante, SQLite ou inferência.
3. Para alterações de schema SQLite, adicione nova migration preservando dados antigos e teste o upgrade até a versão atual (v31+).
4. Valide com `npm run rust:fmt`, `npm run rust:clippy` e `npm run rust:test` (e `npm run test:e2e:desktop` quando impactar IPC/janela Desktop).
