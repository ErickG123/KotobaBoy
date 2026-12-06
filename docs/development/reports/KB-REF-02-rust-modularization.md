# KB-REF-02 - Auditoria e modularizacao Rust

**Data:** 2026-12-04
**Resultado:** PARCIAL

## Escopo e baseline

Foram lidos `AGENTS.md`, `docs/architecture/code-organization.md`, overview, ADRs, toolchain, status, relatorios existentes e manifests Cargo. `.agents/` e instrucoes especificas sob crates/Tauri nao existem. O workspace usa resolver 3, edicao 2024 e Rust 1.98.1 MSVC. `Cargo.lock` permaneceu inalterado. A inspecao de `cargo metadata`, `cargo tree --workspace` e `cargo tree --duplicates` encontrou 10 crates e duplicacoes transitivas de requisitos distintos; nao houve motivo para unifica-las.

O inventario em [KB-REF-02-rust-inventory.csv](KB-REF-02-rust-inventory.csv) cobre 50 arquivos Rust proprios nos 10 crates, incluindo build script, exemplo e testes. Os consumidores e a complexidade sao indicadores textuais de navegacao; recomendacoes foram revisadas semanticamente. O baseline versionado continha 25 fontes Rust.

## Decisoes de arquitetura

A modularizacao concentrou-se em fronteiras naturais: comandos Tauri por dominio, rewind do runtime, protocolo e transporte Ollama, e tipos/queries de storage agrupados por dominio. Nenhum crate novo foi criado. O loop de emulacao, FFI mGBA, callback de audio, worker persistente OCR e fronteiras de persistencia foram preservados para evitar mudancas de ownership, timing ou concorrencia sem justificativa.

| Origem | Elemento | Destino | Visibilidade | Justificativa | Consumidores | Testes |
|---|---|---|---|---|---|---|
| `commands/study.rs` | comandos de estudo e aprendizagem | `commands/study/` por dominio | handlers Tauri | Separa operacoes sem mudar nomes/contratos IPC | frontend e registro | workspace + check |
| `commands/emulator.rs` | gravacao e save states | `commands/emulator/` | handlers Tauri | Separa dominios com fluxos proprios | frontend e runtime | workspace + check |
| `commands/emulator.rs` | comandos de cheats, import/export e validacao `.kbc` | `commands/emulator/cheats.rs` | handlers Tauri no submodulo `cheats` | Isola dominio de pacotes; nomes de comandos Tauri e validacao preservados | frontend, runtime e testes | desktop 28/28 + Clippy |
| `emulator-runtime/src/lib.rs` | buffer de rewind | `emulator-runtime/src/rewind.rs` | interna ao crate | Isola snapshots sem mudar ciclo do core | loop runtime | workspace + check |
| `translation-runtime/src/lib.rs` | protocolo de chat e transporte HTTP | `chat.rs`, `transport.rs` | interna/crate conforme consumidor | Separa protocolo e I/O Ollama | runtime e teste live | unitarios + Ollama live |
| `storage/src/lib.rs` | modelos/operacoes de catalogo | `catalog.rs` | publicos via crate root | Mantem contratos junto das consultas | Tauri e crates consumidores | storage 49/49 |
| `storage/src/lib.rs`, `catalog.rs` | dialogo, corpus e metadados OCR | `dialogue.rs` | publicos via reexport; modulo interno | Separa persistencia textual de ROM | OCR, contexto e comandos | storage 49/49 |
| `storage/src/lib.rs` | entidades e contexto de conhecimento | `knowledge.rs` | publicos via reexport | Contratos de dominio preservados | comandos de conhecimento | storage 49/49 |
| `storage/src/lib.rs` | perfil, evidencias e projecoes | `learning.rs` | publicos via reexport | Agrupa projecoes de aprendizagem | analytics e Tauri | storage 49/49 |
| `storage/src/lib.rs`, `study.rs` | captura e posicao de leitura | `reading.rs` | publicos via reexport | Isola persistencia do leitor do SRS | Reading Sources e Tauri | storage 49/49 |
| `storage/src/lib.rs` | cartoes, SRS e escrita de kanji | `study.rs` | publicos via reexport | Mantem fluxo de estudo coeso | comandos de estudo | storage 49/49 |
| `storage/src/lib.rs` | eventos, notas, bookmarks e queries | `timeline.rs` | publicos via reexport | Contratos junto das operacoes | timeline e Tauri | storage 49/49 |
| `storage/src/lib.rs` | backup e inspecao | `backup.rs` | tipo reexportado; helpers internos | Isola backup sem mudar schema/transacoes | comandos backup | storage 49/49 |
| `storage/src/lib.rs` | dados linguisticos e tracos de kanji | `language.rs` | publicos via reexport | Separa lookup de progresso | dicionario e kanji | storage 49/49 |
| `storage/src/lib.rs` | traducoes, revisoes e glossario | `translation.rs` | publicos via reexport | Contratos junto ao cache/persistencia | traducao e glossario | storage 49/49 |

## Tipos, funcoes e duplicacoes

A auditoria de structs, enums, traits, aliases, funcoes, visibilidade, `unsafe`, imports e consumidores esta discriminada por arquivo no CSV. No storage, contratos de catalogo, dialogo, conhecimento, aprendizagem, leitura, estudo, timeline, backup, linguagem e traducao foram colocados junto as operacoes correspondentes. Tipos relacionados continuam agrupados; nao foi criado um arquivo por struct. O crate root reexporta tipos publicos e preserva os caminhos existentes.

Validacoes repetidas em comandos sao especificas aos contratos e nao foram combinadas. SQL repetido em migrations representa versoes historicas e nao e duplicidade removivel. Nao foram necessarias novas traits, crate comum ou ampliacao de visibilidade. Ownership, lifetimes, locks, alocacoes do callback e codigo `unsafe` nao foram alterados.

## Contratos preservados

Nomes, argumentos e serializacao dos comandos/eventos Tauri permanecem iguais. Schema e migrations SQLite, `Cargo.lock`, C ABI mGBA e formatos Serde nao mudaram. O teste live Ollama foi corrigido para comparar o contexto armazenado com `translation_context_key(context, &[])`, que corresponde ao contrato do comando Tauri.

## Evidencias e validacao

- `npm run check`: arquitetura (200 arquivos), regras 9/9, Prettier, ESLint, Angular 179/179, rustfmt, Clippy `-D warnings` e testes Rust workspace 128/128; as 3 integracoes live ficam ignoradas por padrao.
- `cargo check --workspace --locked`: passou.
- `cargo build --workspace --locked`: passou.
- `cargo check -p kotobaboy-storage --locked` e `cargo test -p kotobaboy-storage --locked`: passaram; storage 49/49.
- `npm run build`: Angular production e Tauri desktop release passaram. Aviso existente: SCSS do emulador 11.63 KiB para limite 8 KiB.
- Workflow Windows local: `scripts/doctor.ps1`, fonte pinada do mGBA, build/smoke C do shim (1/1), fetch dos dados linguisticos, importacao isolada (219,330 palavras/13,108 kanji) e verificador passaram.
- Testes Python do workflow: OCR worker 4/4; benchmark Unicode 1/1. Pester 5.7.1: 12/12; Pester 3.4 preinstalado era incompativel, por isso usei modulo 5.7.1 temporario em `target/`.
- `npm run package`: instalador NSIS x64 gerado localmente (29.58 MiB). O smoke de instalacao/startup foi concluido no runner efemero do GitHub Actions.
- GitHub Actions Windows validation, run [47445274727](https://github.com/ErickG123/KotobaBoy/actions/runs/47445274727) para commit `951ab478a992b570d8175e3e9ba9d748e922bf97`: sucesso integral; todos os passos passaram, incluindo instalacao NSIS, startup do app e smoke do schema 26.
- Ollama local `qwen2.5:3b`: teste live passou 2/2, incluindo traducao e cancelamento.
- Manga OCR local + mGBA: teste live passou 1/1 em soak de 15 minutos e 51,167 frames (924.97 s incluindo OCR frio/aquecido). OCR frio 20,376 ms; worker quente 403 ms; 58.94 FPS durante inferencia fria. Foram medidos 23,721 frames descartados e 830,573 underruns em 43,203,840 callbacks (1.92%). Callback CPAL ativo e samples nao silenciosos observados; audicao subjetiva nao confirmada. Pico agregado de memoria amostrado: 819.2 MiB.
- QA visual nao concluido: Computer Use retornou pipe nativo indisponivel; a janela release iniciou minimizada, e a captura local nao trouxe a janela alvo para foreground. O processo de QA foi encerrado e a captura temporaria removida; nenhum conteudo da interface foi avaliado.
- Revalidacao 2026-12-06: `origin/main` apontava para `7dadee05b749b68af4ca4f54baf27b507cdd2a40`, com arvore limpa. GitHub Actions Windows validation run [47655950323](https://github.com/ErickG123/KotobaBoy/actions/runs/47655950323) terminou `success` para esse SHA e todos os passos do job `validate` passaram. Nova tentativa de inspecao visual pelo Computer Use falhou em `sky.list_apps()` com `Computer Use native pipe is unavailable: failed to connect native pipe: O sistema nao pode encontrar o arquivo especificado. (os error 2)`, inclusive apos reinicializar o runtime; nao houve validacao da interface nem da audibilidade fisica.
- Os runs [47657807843](https://github.com/ErickG123/KotobaBoy/actions/runs/47657807843) e [47659134267](https://github.com/ErickG123/KotobaBoy/actions/runs/47659134267) expuseram a corrida de inicializacao: primeiro o SQLite ainda nao existia apos 8 segundos; depois o arquivo existia, mas ainda estava no schema 24. O smoke foi ajustado para aguardar `PRAGMA user_version=26` por ate 30 segundos, verificar o processo durante a espera e validar novamente as tabelas/colunas. Parser PowerShell e guarda contra execucao local passaram. GitHub Actions Windows validation run [47660395587](https://github.com/ErickG123/KotobaBoy/actions/runs/47660395587), para `d108689e06a123103c31ed4b700e8e507c479872`, passou integralmente; o log do smoke confirmou `user_version=26` e `emulator_timeline_events=True` no pacote instalado.
- `git diff --check`: sem erros; Git sinaliza conversao futura de CRLF para LF em dois arquivos Rust.

## Regras atualizadas

`AGENTS.md` e `docs/architecture/code-organization.md` agora descrevem extracao proporcional, visibilidade minima, ownership e limites de reutilizacao, FFI, concorrencia e caminhos de tempo real. Nao ha diretorio `.agents/` a atualizar.

## Pendencias

A revisao final classificou `commands/emulator.rs`, o loop em `emulator-runtime/src/lib.rs` e a API de `translation-runtime/src/lib.rs` como KEEP: os comandos de cheats foram extraidos para `cheats.rs`; comandos de sessao, frame, audio e input permanecem uma fronteira de dominio; o loop e dono unico de `MgbaCore` e coordena estados no thread do core; provider Ollama delega protocolo e socket aos modulos `chat` e `transport`. Separar mais esses modulos ampliaria interfaces sem reduzir duplicacao ou acoplamento. Permanecem audicao fisica de audio e QA visual manual. Resultado PARCIAL por essas verificacoes manuais; compilacao, testes automatizados e integracoes live passaram.
