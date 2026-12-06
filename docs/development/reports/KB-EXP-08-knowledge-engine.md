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


## Retomada de implementação — exportação e importação do perfil (2026-12-06)

A exportação/importação do perfil foi implementada sem alterar o schema SQLite. O arquivo JSON `formatVersion: 1` contém o perfil e o log de evidências, incluindo itens, dimensões, resultados, proveniência por hash/ID de diálogo e estado de exclusão lógica. A interface permite salvar/carregar localmente; valida estrutura, IDs, enums, relações, contagem (10.000 eventos) e tamanho (12 MiB). O backend revalida o contrato, aplica a importação em transação, preserva eventos idempotentes e rejeita colisões de identidade/evento. O limite local de perfis importados é 32, alinhado à listagem existente.

Matriz: `knowledge-map.page.ts` / `knowledge-profile-archive.validator.ts` / `commands/study/learning.rs` / `storage/src/learning.rs` → export/import JSON v1 → UI do mapa de conhecimento e API storage/Tauri → portabilidade local e merge repetível sem sobrescrever evidência divergente → Vitest 5 casos novos; storage 52/52.

Validação na árvore de trabalho desta alteração: `npm run check` passou (arquitetura 202 arquivos, regras 9/9, Prettier, ESLint, Angular 184/184, rustfmt, Clippy e testes workspace Rust); `npm run build` passou (Angular production e Tauri Release). O aviso existente de `emulator.page.scss` (11,63 KiB para orçamento de 8 KiB) permanece.

Ainda pendentes nesta fase: política de avaliação configurável/versionada, timezone local com tratamento de DST, consultas de assistência e associação automática de exposições/revelações aos fluxos EXP-07/SRS. Importa/exporta até 10.000 eventos; arquivos maiores são recusados sem truncamento. O JSON pode conter hashes de jogos e IDs de capturas, mas não ROMs, texto de diálogo ou screenshots. QA visual permanece fora da validação automatizada.
## Follow-up — configuração por perfil e analytics por fuso (2026-12-06)

Schema 27 adiciona `learning_profile_settings` por perfil, com fuso IANA, mínimo de evidências e limiares inteiros versionados (`qualitative-v1`/`qualitative-custom-v1`). Perfis existentes recebem UTC e os defaults anteriores (3 evidências, 50% reconhecido, 80% consolidado). A configuração é exportada/importada junto ao archive v1; conversão e escrita permanecem transacionais. A página Analytics solicita janelas de dias civis no fuso selecionado e o storage agrega por intervalos UTC explícitos, incluindo dias DST de 23/25 horas. Um teste de migração v26→v27 verifica defaults e preservação do perfil.

Matriz atual: `learning-profile-settings` / `learning_profile_settings` / `learning_profile_settings` / preferências e política independentes por perfil / mapa de conhecimento e Analytics / storage tests de persistência, recálculo, archive e janela local; Vitest cobre limites DST e fuso inválido.

Validação local atual: `npm run check` passou (arquitetura 204 arquivos TypeScript; 9 regras; Prettier; ESLint; Angular 188/188; rustfmt; Clippy sem warnings; workspace Rust: todos os testes ativos passaram, 3 testes live opcionais ignorados por padrão). `npm run build` passou (Angular production e Tauri Rust Release locked); aviso já existente de `emulator.page.scss`: 11,63 KiB frente ao budget de 8 KiB. `cargo test -p kotobaboy-storage schema_twenty_six_migrates_profile_settings_with_compatible_defaults --locked` passou após adicionar teste específico da migração. `git diff --check` passou. GitHub Actions Windows validation [47671468236](https://github.com/ErickG123/KotobaBoy/actions/runs/47671468236) passou integralmente no commit `5273b333b82885ac5f5a3f5956536712f7b4ec22`, incluindo build mGBA/nativo, regras, lint, Angular, Rust, pacote NSIS e smoke de instalação/startup com schema 27. A suíte Pester compatível passou no runner; localmente existe somente Pester 3.4.0, incompatível com `-CI` e com `Should -Be/-Throw` dos testes. Os dois testes live do Ollama com `qwen2.5:3b` passaram: tradução local e cancelamento. A integração OCR real com Manga OCR, mGBA e CPAL passou (`scripts/measure-live-ocr.ps1`): cold 59.824 ms, warm 483 ms, 58,55 FPS durante inferência fria; stream CPAL ativo em 48 kHz estéreo. Na sessão de 15 minutos: 52.338 frames, 1.954 descartes e 227.872 underruns em 43.142.016 frames de callback (0,53%, dentro do limite de 5%); fila final 2.136/16.384. O script coletou 5.652 amostras, pico combinado cargo/test/Python 819 MiB e 93,23 s de CPU acumulada.

Matriz de refatoração: `migrations.rs` / migration 26→27 / settings por perfil / compatibilidade com perfis existentes / perfis previamente cadastrados / teste de migration; archive e tela do mapa / timezone e política / schema 27 + JSON v1 / configurações seguem o perfil / consumidores Angular/Tauri / Vitest e storage; Analytics / agregação UTC / janelas de dia civil no timezone do perfil / correção em DST sem inferir atividade / Analytics e SQLite / três testes de utilitário e teste Rust.

Pendência de código EXP-08: ainda não há associação automática entre revelações opt-in de EXP-07 e evidências por perfil no mapa. Os reviews SRS e tentativas de exercícios já criam evidências em storage; não se deve duplicá-las. A integração de revelações requer identificar perfil/termo de forma explícita, respeitar consentimento existente e evitar import entre features. QA visual permanece reservado à rodada final.
Validação nativa complementar: `ctest --test-dir native/build/mgba-x64-release --output-on-failure` passou (mgba-shim-smoke 1/1).
