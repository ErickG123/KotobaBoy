# KB-EXP-13 — Linha do tempo da aventura e anotações

**Status:** PARCIAL
**Data:** 2026-12-03

## Auditoria e implementação

Os registros existentes estavam espalhados entre diálogos, vocabulário, revisões de cartões, conhecimento e estado de emulação. A fase adiciona uma consulta agregada dos eventos que já possuem timestamp persistido e novas tabelas para notas pessoais e marcadores contextuais. Não cria eventos sintéticos para partidas nem tenta reconstruir progresso por timestamp.

- SQLite passou da v9 para v10 com `personal_notes` e `context_bookmarks`, isoladas por perfil e com índices de contexto. Notas podem ser editadas/removidas e bookmarks editados/removidos; operações exigem diálogo da mesma ROM/sessão quando o ID de diálogo é fornecido.
- A consulta agregada reúne diálogos, vocabulário, revisões de cartão, notas e marcadores. Filtros incluem jogo, perfil e busca textual em japonês/português. Cursor composto `(occurredAt,eventId)` e ordem descendente estável limitam cada página a 100 eventos.
- `/adventure-timeline` agrupa por dia local, expande detalhes, filtra registros, pagina, exporta os itens carregados como JSON/CSV/Markdown e abre diálogo selecionado no histórico correspondente. A exportação não inclui screenshot, ROM, save nem mídia.
- Excluir nota/marcador não remove diálogo, vocabulário ou conhecimento. Excluir perfil segue o cascade já existente para os dados daquele perfil.

## Requisito → implementação → evidência

| Requisito | Implementação | Evidência |
|---|---|---|
| Unificar histórico existente sem duplicar payload | CTE `UNION ALL` com IDs tipados apontando aos registros existentes | teste de paginação/search de `crates/storage/src/lib.rs` |
| Ordenação determinística com timestamp igual e cursor | ordenação `(occurred_at DESC,event_id DESC)` e cursor composto | teste cria eventos no mesmo instante e percorre páginas sem duplicatas |
| Notas/bookmarks por perfil/contexto | tabelas v10, limite de payload, validação de ROM/sessão/diálogo | teste de timeline cobre filtragem entre dois perfis e remoção isolada |
| Busca em kana/kanji e filtro por jogo | SQLite `LIKE` vinculado a parâmetro e filtros opcionais | teste busca `冒険` e filtra hash do jogo |
| Exportação seletiva | página gera JSON, CSV e Markdown a partir dos registros já carregados | build compilou o fluxo; download real aguarda QA desktop |
| Sessões, branches, screenshot/save state/rewind e replay seguro | Ainda não integrados à timeline; não há botão de replay | pendente; restore segue fluxos existentes do emulador e não é inferido do histórico |

## Validação executada

- `npm run check`: passou após corrigir a expectativa do teste de cursor. Arquitetura (92 arquivos TypeScript), testes arquiteturais 9/9, lint/formato, Angular 49/49, rustfmt, Clippy `-D warnings` e workspace Rust completos. Integrações opcionais que dependem de Ollama/modelos locais continuam ignoradas.
- `cargo test -p kotobaboy-storage timeline_paginates_stable_ties_and_keeps_notes_and_bookmarks_profile_scoped --locked`: passou 1/1.
- `npm run build`: passou com os chunks de produção `adventure-timeline-page` e `history-page`, além de Tauri Release locked. O primeiro build detectou um nome de campo inexistente (`game.title`); a página foi ajustada ao contrato real (`fileName`) e o build passou.
- Aviso Angular não bloqueante permanece em `emulator.page.scss`: 10,72 KiB para orçamento de 8 KiB.
- Sem desktop aberto, teste manual de download/scroll/link ou CI remoto alegado.

## Limitações e recuperação

O histórico não contém eventos de início/fim de sessão, captura manual sem OCR salvo, screenshot, quick-save/state, rewind nem marcadores de branch. Diálogos e vocabulário antigos não guardam perfil; são eventos históricos globais quando um perfil é selecionado. Revisões de cartões têm perfil. Não há agrupamento por sessão, branch-awareness, política de retenção, virtualização, seleção de mídia, backup/restore a partir da timeline ou export de histórico completo além da janela carregada. Ao remover o diálogo-fonte, a FK fica nula e o texto da nota/marcador continua; a UI ainda não apresenta um estado tombstone explícito.

Rollback: código e rota podem ser revertidos preservando o schema v10 e as tabelas. Não rebaixar `user_version` ou excluir notes/bookmarks já usados. As tabelas são removidas em cascata apenas quando o usuário apaga o respectivo perfil.

## Decisão

**PARCIAL.** Histórico existente, filtros, paginação estável, anotações e marcadores estão integrados. Eventos da sessão/emulador, branches e restauração confirmada com backup continuam pendentes; a página não promete replay.

## Revalidação na retomada — 2026-12-03

A auditoria do prompt confirmou que a consulta existente agrega somente entidades já persistidas (diálogo, vocabulário, revisão, nota e bookmark). Ela não cria eventos `session-start/end`, análise, screenshot, save state ou rewind; a sessão do emulador é apenas um contador em memória da UI. Não existe vínculo entre cursor da timeline e save state validado/compatível nem criação de branch após carregar estado. Por isso não foi adicionada uma ação de replay nem eventos derivados de timestamp. Os dados existentes permanecem navegáveis sem a ROM porque a consulta usa o banco local.

Após a migration v23→v24 da EXP-12A, `npm run check` (182 TS, arquitetura 9/9, Angular 164/164 e workspace Rust) e `npm run build` (Angular production/Tauri Release locked) passaram; ambos incluem regressão da timeline no workspace. O teste `timeline_paginates_stable_ties_and_keeps_notes_and_bookmarks_profile_scoped` está na suíte completa. QA manual de timezone, busca, paginação, edição/exclusão e exports continua pendente. EXP-13 permanece **PARCIAL**.

## Follow-up EXP-13 — sessões observáveis

A timeline agora registra sessões de jogo com IDs distintos por carregamento de ROM. A troca de ROM encerra a sessão anterior e cria a próxima em uma transação SQLite; fechar a janela principal encerra a ativa com motivo explícito. `save_dialog`, recuperação de contexto da história e afirmações usam o ID de sessão ativo. O CTE da timeline lista eventos de início/fim, mesmo sem ROM conectada; remover o jogo preserva os eventos e limpa apenas o hash (FK `ON DELETE SET NULL`).

A migration v24→v25 cria `adventure_sessions` e índice. Sessões sem evento de encerramento (por exemplo, queda de processo) permanecem abertas no histórico; não são encerradas retrospectivamente por suposição. A continuação v25→v26 registra metadados de captura de tela, slot salvo e retrocesso, vinculados à sessão ativa. A timeline não armazena imagens nem conteúdo de save state. Branches, snapshots de save/rewind navegáveis e retorno seguro continuam pendentes; não há replay.

- `cargo test -p kotobaboy-storage --locked`: 48/48 passou, incluindo migration v24→v25, rotação atômica, encerramento idempotente, eventos na timeline e retenção ao remover jogo.
- `cargo test -p kotobaboy-desktop --locked`: 26/26 passou, incluindo coordenação do ID de sessão no adapter Tauri.
- `cargo check -p kotobaboy-desktop --locked`: passou.
- `npm run check`: passou (182 arquivos TypeScript, arquitetura 9/9, Angular 164/164, lint, Prettier, rustfmt, Clippy e workspace Rust). Dois testes live Ollama foram ignorados por dependerem de serviço/modelo local.
- `npm run build`: passou (Angular production e Tauri/Cargo desktop Release locked). O diretório `target/third-party-resources` existia; permaneceu o aviso de SCSS do emulador, 11,63 KiB para budget de 8 KiB.
- O smoke NSIS foi elevado para schema v25 e valida a tabela de sessões; o parser PowerShell passou. Instalação real continua dependente de runner/QA.

## Follow-up — eventos de captura, save e retrocesso

A migration v25→v26 adiciona `emulator_timeline_events`. Captura registra dimensões, save state registra nome/slot e rewind registra o retrocesso em memória; o adapter preenche o ID da sessão ativa, e storage rejeita eventos de sessão/jogo incompatíveis. Esses registros são metadados locais: blobs PNG e bytes dos estados permanecem nos armazenamentos já existentes.

A UI da timeline reconhece os três novos tipos. Exclusão da imagem não apaga o registro histórico, que não promete abrir mídia nem restaurar estado. Branches após carregar um estado, snapshots navegáveis, restauração com backup/compatibilidade e QA manual continuam pendentes.

Validação local desta continuação: `cargo fmt --all`; testes focados de gravação vinculada à sessão e migration v24→v26 passaram; `cargo check -p kotobaboy-desktop --locked` passou; `npm run check` passou (arquitetura 9/9, Angular 165/165, Clippy e workspace Rust, com 3 integrações live opcionais ignoradas); `npm run build` passou com Angular production e Cargo/Tauri Release locked. O parser PowerShell do smoke passou. O smoke NSIS agora exige schema v26 e a tabela nova, mas ainda não foi executado no runner para este código. O build conserva o aviso SCSS do emulador (11,63 KiB para budget de 8 KiB).

## Follow-up — filtro e agrupamento por sessão

A consulta aceita filtro exato por ID de sessão e paginação pelo cursor composto `(occurredAt,eventId)`, tipado em `TimelineCursor` dentro de `AdventureTimelineQuery`. A tela lista sessões, permite filtrar uma e agrupa os eventos carregados por sessão e dia local. Consultar uma ROM não inclui sessões órfãs de outro jogo após a remoção da entrada da biblioteca; o histórico sem filtro mantém esses registros.

Regressões cobrem paginação/cursor, filtro por sessão e ausência de cruzamento após remoção do jogo. A utilidade de agrupamento tem teste para duas sessões e eventos sem sessão no mesmo dia. Validação completa: `npm run check` passou (9 regras arquiteturais, 165 testes Angular, Clippy e workspace Rust; 3 integrações live opcionais ignoradas); `cargo check -p kotobaboy-desktop --locked` e `npm run build` passaram, incluindo Angular production e Tauri Release locked. O build mantém o aviso de orçamento SCSS do emulador (11,63 KiB para 8 KiB).

EXP-13 permanece **PARCIAL**.

EXP-13 permanece **PARCIAL**: agrupamento e filtro por sessão estão implementados; ainda faltam precisão subsegundo, links para abrir capturas, branches explícitos após load/rewind e QA manual. Eventos de save state agora podem restaurar snapshots de slots nomeados quando a ROM/core e o arquivo retido forem compatíveis; isso não reconstrói replay nem recupera snapshots já removidos pela retenção.

## Follow-up — backup antes de carregar slot

`load_state_slot` valida ROM, core/schema e tamanho do arquivo de destino antes de tocar no runtime. Antes de chamar `runtime.load_state`, grava o estado corrente em formato KBST2 no diretório local `states/<sha256>/recovery`, com o estado atual e até três gerações anteriores. Falha ao capturar ou persistir o backup impede a restauração. A confirmação na UI explica que o backup local será criado.

O teste `pre_restore_backup_uses_the_pinned_rom_and_keeps_three_recoverable_generations` passou (1/1); `npm run check` passou (arquitetura 9/9, Angular 165/165, Clippy e workspace Rust; 3 integrações opcionais ignoradas) e `npm run build` passou até Tauri Release locked. O build mantém o aviso SCSS do emulador (11,63 KiB para budget de 8 KiB). Isso protege o estado corrente ao carregar um slot nomeado, mas ainda não implementa retorno a snapshots da timeline, retenção configurável nem backup de importação/quick-resume. EXP-13 permanece **PARCIAL**.

## Follow-up — retorno a snapshot registrado

Novos eventos de save state guardam uma referência estruturada ao slot fixo e ao `savedAt` exato. Cada slot conserva os dez arquivos mais recentes; snapshots mais antigos podem deixar de estar disponíveis enquanto seus eventos históricos permanecem. A timeline só oferece a ação quando a ROM ativa corresponde ao evento; o comando nativo revalida slot, timestamp, arquivo regular, limite de tamanho, SHA-256 da ROM e tag de core/schema. Antes do load, o estado corrente é salvo em `states/<sha256>/recovery/before-timeline-restore.state` com três gerações rotativas. Sucesso gera novo evento de referência ao mesmo snapshot. Não há replay baseado em horário nem branch explícito para todos os eventos.

O teste Rust `slot_history_retention_keeps_the_latest_ten_exact_snapshots` passou; os testes Angular de referência segura passaram (2/2). `npm run check` passou (arquitetura 9/9, Angular 172/172, Clippy e workspace Rust; 3 integrações live opcionais ignoradas). `npm run build` passou com Angular production e Tauri Release locked; o aviso SCSS de 11,63 KiB/8 KiB permanece. QA visual/desktop de retorno e interrupção continua pendente.
