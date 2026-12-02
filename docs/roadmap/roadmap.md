# Roadmap KB-00 a KB-09

Fases sequenciais. Não executar o pacote todo em paralelo. Pré-requisitos opcionais não bloqueiam emulação, salvo dependência demonstrada.

| Fase | Escopo | Critério de saída |
|---|---|---|
| KB-00 | Auditoria, decisões e regras | Inventário real, regras, arquitetura, ADRs, roadmap e status honesto registrados. |
| KB-01 | Toolchain Windows e scripts de bootstrap | Requisitos detectados de forma idempotente; versões fixadas; scripts com check/WhatIf e instruções de bloqueio. |
| KB-02 | Monorepo Angular/Tauri/Rust e shell desktop | Workspace criado sem nesting acidental; shell compila; contratos iniciais e permissões mínimas. |
| KB-03 | Download, compilação e smoke test mGBA | Revisão e hashes fixados; build CMake reproduzível; smoke test com homebrew autorizado. |
| KB-04 | FFI segura e runtime Rust | Shim C e bindings da mesma revisão; invariantes documentados; ciclo de vida validado. |
| KB-05 | Emulador funcional | Vídeo, áudio, controles e saves medidos e funcionais com fixture autorizada. |
| KB-06 | Captura de texto, OCR local e benchmark | Captura e worker local cancelável; benchmark reproduzível de OCR pixelado. |
| KB-07 | Dicionários, SQLite e NLP japonês | Persistência/migrações; proveniência; licenças dos dados verificadas; NLP local integrado. |
| KB-08 | Tradução opcional e integração vertical | Tradução opt-in claramente identificada; integração ponta a ponta; dados locais protegidos. |
| KB-09 | Validação, CI, empacotamento e documentação | CI e pacote reproduzíveis; matriz de validação; documentação de instalação e licenças completa. |

## Regras de avanço

- Revisar os pré-requisitos demonstrados no relatório da fase anterior antes de iniciar a próxima.
- Registrar cada fase em `docs/development/reports/KB-XX.md`, atualizar `docs/development/status.md` e classificar CONCLUÍDA, PARCIAL ou BLOQUEADA.
- Fixar versões/tags/commits/hashes aplicáveis; não declarar sucesso sem saída real de comando/teste.
- Manter ROMs, BIOS, saves, modelos e caches fora do Git. Usar somente homebrew autorizado e fixtures próprias.
- Tradução remota é opcional e nunca recebe frames, ROMs ou saves por padrão.
