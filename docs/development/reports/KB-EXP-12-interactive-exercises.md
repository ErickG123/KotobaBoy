# KB-EXP-12 — Exercícios interativos e revisão espaçada

**Status:** PARCIAL
**Data:** 2026-12-03

## Auditoria e implementação

EXP-08 já fornecia perfis locais e eventos de conhecimento qualitativos, mas não havia agenda de cartões. Foi acrescentada uma página de revisão com cartões de palavra, frase, kanji, gramática e áudio; resposta livre antes de revelar; autoavaliação em quatro níveis; e cadastro manual de cartão com frase de origem opcional. O cadastro não consome OCR automaticamente, então texto não revisado não vira questão por acidente.

- O schema SQLite foi atualizado de v8 para v9 de forma aditiva. Novas tabelas `study_cards` e `study_review_events` isolam cartão e histórico por perfil; índice ordena cartão vencido. Sem migração destrutiva dos dados existentes.
- Cartões duplicados no mesmo perfil/tipo/frente/verso/origem retornam o mesmo ID. O limite de consulta é 200 cartões.
- O agendador `kotobaboy-sm2-4grade-v1` recebe horário determinístico, quatro avaliações, ease entre 1,3 e 2,8, reaprendizado de 10 minutos quando “Errei” e datas em epoch UTC. O evento de revisão é append-only e a agenda materializada é atualizada na mesma transação.
- Página carregada sob demanda em `/study`, com seleção/criação de perfil. A saída de voz e LLM não são dependências para revisar; TTS da EXP-11 continua opcional.

## Requisito → implementação → evidência

| Requisito | Implementação | Evidência |
|---|---|---|
| Cartões por perfil e review diário vencido | SQLite v9, consultas limitadas e página Revisão diária | testes storage de deduplicação, perfil, due date e migração |
| Autoavaliação em quatro níveis e agendamento determinístico | Scheduler SM-2 de quatro grades, versão persistida e horário recebido do comando | teste de sequência Good → Again, intervalos e overflow de timestamp |
| Resposta antes da revelação | campo de tentativa temporário na tela; o texto digitado não é salvo | compilação Angular; QA de interação manual pendente |
| Fonte de estudo sem OCR cru automático | criação manual e campo opcional “frase revisada” | revisão do caminho de UI e validação de tamanho no storage |
| Portabilidade de cartões | Pacote JSON validado com importação transacional e deduplicação, CSV UTF-8 e TSV de três campos para import manual no Anki | testes utilitários e transacionais; sem mídia nem histórico de revisão no pacote |
| Cloze de partícula/conjugação | Fonte selecionável apenas após correção explicitamente salva; Lindera local fornece candidatos e offsets UTF-16 preservados | teste de offsets/validação do gerador e teste de storage de proveniência |
| Cloze, sentence builder, gerador de leitura, rubricas de paráfrase/semântica e tentativas reprocessáveis | Cloze de partícula/conjugação agora é gerado a partir de fonte confirmada; demais geradores e tentativas persistidas ainda pendem | teste local do gerador e de proveniência; sem snapshots de tentativas |
| Atualização idempotente de EXP-08 | Ainda não ligada ao scheduler; os dois históricos permanecem separados para não classificar incorretamente cartões de frase | pendente de contrato de identidade e transação conjunta |

## Validação executada

- `cargo test -p kotobaboy-storage --locked`: 19/19 testes passaram. O primeiro ciclo apontou uma expectativa de migration ainda fixa em schema 8; ela foi atualizada para assertar v9 e as tabelas novas, e a suíte passou.
- `npm run check`: passou com doctor, arquitetura (87 arquivos TypeScript), testes arquiteturais 9/9, Prettier, ESLint, Angular 46/46, `cargo fmt`, Clippy `-D warnings` e testes Rust do workspace; duas integrações opcionais Ollama foram ignoradas. Sem acesso/afirmação de CI remoto.
- `npm run build`: passou com bundle Angular production (inclui lazy chunk `study-page`) e Tauri Release locked.
- O aviso existente de orçamento segue: `emulator.page.scss` 10,72 KiB para 8 KiB.
- `cargo test -p kotobaboy-japanese-nlp grammar::tests::offsets_remain_interoperable_after_supplementary_unicode --locked`: 1/1 passou durante a investigação do diagnóstico de `GrammarMatch`; o código usa `found.span.start_utf16`/`end_utf16`.

## Limitações, privacidade e recuperação

O texto de tentativa fica apenas na memória do componente. A tabela de histórico guarda avaliação e agenda, mas não snapshots completos de resposta/rubrica. O formulário cria cartões sem `gameSha256`/`dialogId`; vínculo direto à captura, áudio em mídia, baralhos explícitos, exclusão/edição de cartão, export de histórico e backups continuam pendentes. A exportação CSV/JSON/TSV inclui apenas conteúdo; o JSON importado não restaura agenda SRS, histórico, fontes de ROM/captura ou mídia. Due dates são epochs UTC, sem definição do “dia de estudo” do fuso local/DST. A função de evidência EXP-08 não é chamada nesta fase.

Rollback: não rebaixar `user_version` nem remover colunas/tabelas após migração. A migration v12 é aditiva; `correction_confirmed` começa em zero, sem reclassificar texto OCR antigo. O formulário não salva áudio nem transcrição.

## Decisão

**PARCIAL.** Persistência local, cartão manual, revisão vencida e scheduler testado estão operacionais. Os geradores variados, rubricas semânticas, export de histórico e integração de evidências permanecem para iteração posterior.

## Revalidação — 2026-12-03

- `/study` exporta até 5.000 cartões do perfil em JSON versionado, CSV UTF-8 e TSV de três campos (frente, verso e tags) para importação manual no Anki. Exportação omite perfil, SHA da ROM, ID da captura e agenda local.
- A importação aceita apenas pacote JSON KotobaBoy v1, no máximo 10 MiB/5.000 cartões, valida os campos e grava em transação SQLite por perfil. Duplicatas são ignoradas; falha não deixa importação parcial. Agenda e histórico SRS do destino não são substituídos.
- A listagem de export é isolada por perfil e inclui cartões vencidos e futuros. Testes cobrem isolamento, rollback atômico, deduplicação, escaping CSV/TSV, privacidade e validação JSON.
- `cargo test -p kotobaboy-storage --locked`: 27/27 passou; teste Angular focado de exportação/importação: 3/3 passou.
- `npm run check` passou: arquitetura 132 TS, regras de arquitetura 9/9, Angular 70/70, Rust 91 passaram e 3 integrações live opcionais ignoradas; format, lint, rustfmt e Clippy passaram.
- `npm run build` passou com Angular production e Tauri Release locked. Aviso atual não bloqueante: `emulator.page.scss` 10,90 KiB para limite 8 KiB.
- QA manual de navegação, revisão SRS no app e import pelo Anki fica para o usuário. O TSV não inclui mídia nem é importado automaticamente pelo aplicativo; no Anki, mapear os três campos durante a importação.
- Schema SQLite v12 adiciona `dialogs.correction_confirmed` (default `0` para registros antigos). Somente a ação explícita de correção/confirmar no histórico marca o texto elegível para exercícios; OCR inicial segue excluído.
- O gerador cria cloze de partícula/forma conjugada e exercício de leitura de kanji a partir da leitura local do Lindera. Respostas de leitura aceitam apenas a grafia dicionarizada em katakana ou sua forma hiragana equivalente; cloze continua com validação exata (NFC/trim externo). Exercício e cartão opcional ficam ligados a `dialogId`/SHA da ROM. Dificuldade não é estimada e tentativas ficam em memória, sem gravação como `Attempt` nem projeção em EXP-08.

**Decisão:** continua **PARCIAL**. Interpretação livre gerada, sentence builder, leitura contextual/compreensão, listening, rubricas semânticas, tentativas reprocessáveis, integração idempotente EXP-08, export de histórico, mídia e dia SRS por fuso/DST permanecem pendentes.
