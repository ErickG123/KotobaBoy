# KB-EXP-08 — Mapa pessoal de conhecimento

**Status:** PARCIAL
**Data:** 2026-12-03

## Implementado

- Schema v8 adiciona perfis locais independentes, itens por tipo/lema/leitura/chave de sentido e log idempotente de evidências. Chaves distintas mantêm homógrafos/sentidos separados.
- Eventos suportados: exposição, consulta, revelação, resposta, revisão e autoavaliação. Somente resposta/revisão/autoavaliação explícitas influenciam as estimativas; exposure/lookup/reveal não produzem domínio.
- Projeção determinística `qualitative-v1` nas dimensões reconhecimento, significado, leitura, uso em frase e retenção: desconhecido sem respostas; em estudo abaixo de três respostas ou sem limiar; reconhecido com pelo menos três e ao menos metade correta; consolidado com pelo menos três e 80% correta. A UI mostra contagens, sem porcentagem estimada ou equivalência JLPT.
- Perfil pode ser criado, selecionado e removido; exclusão remove evidências e itens por cascade. UI permite registrar avaliação/evento e acompanhar dimensões por perfil.

## Evidência

- `cargo test -p kotobaboy-storage --locked`: 17 testes passaram, incluindo sentidos distintos, idempotência, exposição passiva ignorada, projeção repetível, dimensões e isolamento/exclusão de perfil.
- `cargo check -p kotobaboy-desktop --locked`: passou com comandos Tauri tipados para perfil/evidência/estimativa.
- `npm run check`: passou em 2026-12-03. Incluiu doctor, arquitetura (70 arquivos e 9/9 regras), formato, lint sem avisos, 39 testes Angular, rustfmt, Clippy com `-D warnings` e testes Rust do workspace; 3 integrações live opcionais foram ignoradas por dependerem de serviços/modelos locais.
- `npm run build`: passou em 2026-12-03, incluindo bundle Angular de produção e Tauri Release locked. O aviso existente de orçamento de `emulator.page.scss` (9,64 KiB/8 KiB) permanece.

## Limitações

Eventos não podem ser corrigidos/apagados individualmente e a UI não mostra amostra de evidências nem edição/replay explícito; falta exportar/importar perfil. A preferência ainda não separa timezone. Exposição/revelação não é registrada automaticamente pelos fluxos de jogo, vocabulário, SRS ou EXP-07. Não há recompute acionado por correção/exclusão, política configurável/versionamento além do identificador qualitativo fixo, nem evidência associada a um dialog id na UI.

## Recuperação

Schema v8 migra aditivamente. Excluir um perfil é destrutivo e pede confirmação na UI; restaure backup do banco para recuperar. Builds antigos não entendem v8 e requerem restauração pré-migração para rollback.

## Follow-up — revisão de evidências (2026-12-03)

- Schema v22 adiciona `learning_events.excluded_at` e índice parcial, preservando eventos para auditoria. A projeção qualitativa e os agregados diários ignoram eventos desconsiderados.
- O mapa lista até 200 evidências recentes do perfil atual. **Desconsiderar** e **Reincluir** alteram somente a participação da evidência nos cálculos; para corrigir, registre a avaliação substituta e desconsidere a anterior.
- Comprovação local: `cargo test -p kotobaboy-storage --locked` passou 43/43; `npm run check` passou (arquitetura 178 arquivos/9 regras, Angular 160/160 e Rust workspace, 3 integrações live opcionais ignoradas); `npm run build` foi reexecutado após a alteração e concluiu Angular production e Tauri Release locked. Aviso de orçamento SCSS do emulador: 11,16 KiB/8 KiB.
- O smoke NSIS agora verifica schema v22 e `excluded_at`; o parser PowerShell ainda precisa ser executado para esta atualização e o smoke do instalador não foi executado nesta rodada.

Limitações restantes: exportação/importação de perfil e fuso configurável; política versionada e ligação automática de exposição/revelação aos fluxos EXP-07/SRS; correção requer nova avaliação e exclusão lógica manual. Exclusão de perfil continua destrutiva. Revisão visual/manual aguarda a rodada final.
