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
| Export/import Anki, CSV/JSON e mídia | Não implementado | pendente |
| Cloze, sentence builder, gerador de leitura, rubricas de paráfrase/semântica e tentativas reprocessáveis | Não implementados nesta entrega | pendente |
| Atualização idempotente de EXP-08 | Ainda não ligada ao scheduler; os dois históricos permanecem separados para não classificar incorretamente cartões de frase | pendente de contrato de identidade e transação conjunta |

## Validação executada

- `cargo test -p kotobaboy-storage --locked`: 19/19 testes passaram. O primeiro ciclo apontou uma expectativa de migration ainda fixa em schema 8; ela foi atualizada para assertar v9 e as tabelas novas, e a suíte passou.
- `npm run check`: passou com doctor, arquitetura (87 arquivos TypeScript), testes arquiteturais 9/9, Prettier, ESLint, Angular 46/46, `cargo fmt`, Clippy `-D warnings` e testes Rust do workspace; duas integrações opcionais Ollama foram ignoradas. Sem acesso/afirmação de CI remoto.
- `npm run build`: passou com bundle Angular production (inclui lazy chunk `study-page`) e Tauri Release locked.
- O aviso existente de orçamento segue: `emulator.page.scss` 10,72 KiB para 8 KiB.
- `cargo test -p kotobaboy-japanese-nlp grammar::tests::offsets_remain_interoperable_after_supplementary_unicode --locked`: 1/1 passou durante a investigação do diagnóstico de `GrammarMatch`; o código usa `found.span.start_utf16`/`end_utf16`.

## Limitações, privacidade e recuperação

O texto de tentativa fica apenas na memória do componente. A tabela de histórico guarda avaliação e agenda, mas não snapshots completos de resposta/rubrica. O formulário cria cartões sem `gameSha256`/`dialogId`; vínculo direto à captura, áudio em mídia, baralhos explícitos, exclusão/edição de cartão, export/import e backups continuam pendentes. Due dates são epochs UTC, sem definição do “dia de estudo” do fuso local/DST. A função de evidência EXP-08 não é chamada nesta fase.

Rollback: código novo pode ser removido preservando a migration v9 e suas tabelas; elas ficam vazias para instalações que não usem o recurso. Não rebaixar `user_version` nem apagar tabelas já utilizadas. O formulário não salva áudio nem transcrição.

## Decisão

**PARCIAL.** Persistência local, cartão manual, revisão vencida e scheduler testado estão operacionais. Os geradores variados, rubricas semânticas, interoperabilidade de export e integração de evidências permanecem para iteração posterior.
