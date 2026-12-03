# KB-EXP-06 — Contexto da aventura e base de conhecimento

**Status:** PARCIAL
**Data:** 2026-12-03

## Implementado

- Schema SQLite v7 adiciona entidades por jogo (personagem, local, item, missão, evento, termo) com aliases e afirmações vinculadas a uma captura, sessão e origem: observação, inferência ou confirmação humana.
- Tela Contexto da aventura permite criar entidades e afirmações manualmente, inspecionar o texto fonte e montar uma prévia de contexto. Não há geração automática de fatos ou ingestão externa.
- Retrieval valida que cursor, jogo e sessão pertencem juntos; retorna apenas afirmações até `dialog_id`, com limite de 128 afirmações consultadas e orçamento de 4.000 caracteres. Para tradução, é opt-in separado e limitado a 500 caracteres, combinado com diálogos recentes dentro do limite total do provider.
- `list_dialogs` agora retorna sessionId para filtrar evidências da sessão atual. O cache de tradução diferencia o contexto resultante.
- O prompt existente codifica contextos como JSON e os descreve como dados não confiáveis. O antisspoiler limita o material recuperado, sem afirmar controle sobre conhecimento prévio do Ollama.

## Evidência

- `cargo test -p kotobaboy-storage --locked`: 16 testes passaram, incluindo isolamento entre jogo/sessão, rejeição de cursor de outra sessão e fatos posteriores ao cursor.
- `cargo check -p kotobaboy-desktop --locked`: passou após registrar os comandos Tauri da feature.
- `npm run check`: passou em 2026-12-03; arquitetura 67 arquivos/9 testes, Angular 38 testes, Rust 69 passaram, 3 integrações locais opcionais ignoradas; lint, format, rustfmt e Clippy passaram.
- `npm run build`: passou Angular production e Tauri Release locked. Aviso existente: `emulator.page.scss` 9,64 KiB/8 KiB.
- Testes unitários e build não substituem inspeção visual da UI; QA manual continua reservado para o final.

## Limitações

A tabela atual não registra branch de save state; usa sessão do aplicativo e cursor monotônico de diálogo. Ainda faltam perfis linguísticos de falantes, atribuição/correção de falante, merge/split, editar/excluir afirmações com revisão/rollback, conflitos contraditórios apresentados na UI, filtros completos e links de evidência navegáveis. O modo antisspoiler não pode impedir o modelo de usar conhecimento prévio.

## Recuperação

Schema v7 é aditivo sobre v6. Builds anteriores não entendem o schema novo; para reverter o executável, restaure junto uma cópia do banco feita antes da migração. Entidades e afirmações são apagadas em cascade quando jogo ou diálogo fonte é apagado.
