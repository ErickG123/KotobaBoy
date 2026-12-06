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
| Resposta antes da revelação | resposta é avaliada antes da revelação; ao verificar, a tentativa é salva no banco local com snapshot por perfil | teste storage idempotente/snapshot; QA de interação manual pendente |
| Fonte de estudo sem OCR cru automático | criação manual e campo opcional “frase revisada” | revisão do caminho de UI e validação de tamanho no storage |
| Portabilidade de cartões | Pacote JSON validado com importação transacional e deduplicação, CSV UTF-8 e TSV de três campos para import manual no Anki | testes utilitários e transacionais; sem mídia nem histórico de revisão no pacote |
| Cloze de partícula/conjugação | Fonte selecionável apenas após correção explicitamente salva; Lindera local fornece candidatos e offsets UTF-16 preservados | teste de offsets/validação do gerador e teste de storage de proveniência |
| Cloze, sentence builder, gerador de leitura, rubricas de paráfrase/semântica e tentativas reprocessáveis | Cloze e leitura de kanji são gerados de fonte confirmada; tentativa guarda snapshot e resposta. Sentence builder, tradução livre e rubricas semânticas ainda pendem | testes de gerador, storage, migração e projeção de conhecimento |
| Atualização idempotente de EXP-08 | Cada tentativa verificada cria evento `answer` na dimensão lexical `reading` ou `sentenceUse`, na mesma transação SQLite; SRS de cartões permanece avaliação independente | teste valida retry, colisão, perfil isolado, origem e contagem de conhecimento |

## Validação executada

- `cargo test -p kotobaboy-storage --locked`: 19/19 testes passaram. O primeiro ciclo apontou uma expectativa de migration ainda fixa em schema 8; ela foi atualizada para assertar v9 e as tabelas novas, e a suíte passou.
- `npm run check`: passou com doctor, arquitetura (87 arquivos TypeScript), testes arquiteturais 9/9, Prettier, ESLint, Angular 46/46, `cargo fmt`, Clippy `-D warnings` e testes Rust do workspace; duas integrações opcionais Ollama foram ignoradas. Sem acesso/afirmação de CI remoto.
- `npm run build`: passou com bundle Angular production (inclui lazy chunk `study-page`) e Tauri Release locked.
- O aviso existente de orçamento segue: `emulator.page.scss` 10,72 KiB para 8 KiB.
- `cargo test -p kotobaboy-japanese-nlp grammar::tests::offsets_remain_interoperable_after_supplementary_unicode --locked`: 1/1 passou durante a investigação do diagnóstico de `GrammarMatch`; o código usa `found.span.start_utf16`/`end_utf16`.

## Limitações, privacidade e recuperação

Tentativas verificadas ficam no banco local por perfil; o histórico expõe as 20 mais recentes e mantém snapshots completos para evolução futura da rubrica. Tentativas ainda não têm export dedicado nem reprocessamento com rubrica atualizada. O formulário cria cartões sem `gameSha256`/`dialogId`; vínculo direto a captura fora do fluxo de exercício, áudio em mídia, baralhos explícitos e exclusão/edição de cartão continuam pendentes. A exportação CSV/JSON/TSV inclui apenas conteúdo dos cartões; o JSON importado não restaura agenda SRS, revisões, tentativas, fontes de ROM/captura ou mídia. Due dates são epochs UTC, sem definição do “dia de estudo” do fuso local/DST. Exercícios objetivos projetam evidência em EXP-08; respostas abertas e revisão SRS de cartões ainda não são integradas.

Rollback: não rebaixar `user_version` nem remover colunas/tabelas após migração. As migrations v12 e v13 são aditivas; `correction_confirmed` começa em zero, sem reclassificar texto OCR antigo. Tentativas e evidências são gravadas atomicamente e removidas em conjunto se o perfil for excluído. O formulário não salva áudio nem transcrição.

## Decisão

**PARCIAL.** A revisão local e os cartões estão operacionais. Consulte as revalidações abaixo para o estado atual dos geradores, tentativas e projeção EXP-08; continuam pendentes as capacidades listadas em cada decisão posterior.

## Revalidação — 2026-12-03

- `/study` exporta até 5.000 cartões do perfil em JSON versionado, CSV UTF-8 e TSV de três campos (frente, verso e tags) para importação manual no Anki. Exportação omite perfil, SHA da ROM, ID da captura e agenda local.
- A importação aceita apenas pacote JSON KotobaBoy v1, no máximo 10 MiB/5.000 cartões, valida os campos e grava em transação SQLite por perfil. Duplicatas são ignoradas; falha não deixa importação parcial. Agenda e histórico SRS do destino não são substituídos.
- A listagem de export é isolada por perfil e inclui cartões vencidos e futuros. Testes cobrem isolamento, rollback atômico, deduplicação, escaping CSV/TSV, privacidade e validação JSON.
- `cargo test -p kotobaboy-storage --locked`: 27/27 passou; teste Angular focado de exportação/importação: 3/3 passou.
- `npm run check` passou: arquitetura 132 TS, regras de arquitetura 9/9, Angular 70/70, Rust 91 passaram e 3 integrações live opcionais ignoradas; format, lint, rustfmt e Clippy passaram.
- `npm run build` passou com Angular production e Tauri Release locked. Aviso atual não bloqueante: `emulator.page.scss` 10,90 KiB para limite 8 KiB.
- QA manual de navegação, revisão SRS no app e import pelo Anki fica para o usuário. O TSV não inclui mídia nem é importado automaticamente pelo aplicativo; no Anki, mapear os três campos durante a importação.
- Schema SQLite v12 adiciona `dialogs.correction_confirmed` (default `0` para registros antigos). Somente a ação explícita de correção/confirmar no histórico marca o texto elegível para exercícios; OCR inicial segue excluído.
- O gerador cria cloze de partícula/forma conjugada e exercício de leitura de kanji a partir da leitura local do Lindera. Respostas de leitura aceitam apenas a grafia dicionarizada em katakana ou sua forma hiragana equivalente; cloze continua com validação exata (NFC/trim externo). Exercício e cartão opcional ficam ligados a `dialogId`/SHA da ROM. Dificuldade não é estimada.

**Decisão:** continua **PARCIAL**. Interpretação livre gerada, sentence builder, leitura contextual/compreensão, listening, rubricas semânticas, reprocessamento da rubrica histórica, export de tentativas/cartões com mídia e dia SRS por fuso/DST permanecem pendentes.

## Tentativas e evidência EXP-08 — 2026-12-03

- Schema v13 adiciona `study_attempts`; a migração v12→v13 não altera eventos de conhecimento ou revisões anteriores. Cada tentativa confirmada guarda resposta, resultado, template do exercício e snapshot separado da rubrica.
- O comando Rust valida limites, formato/versão, respostas aceitas correspondentes ao alvo e a correspondência entre snapshot e diálogo confirmado; recalcula a resposta exata com trim + NFC e rejeita resultado contraditório. A gravação da tentativa e do evento `answer` de EXP-08 ocorre numa única transação SQLite; idempotência usa o mesmo `eventId`, e a reutilização com dados diferentes é rejeitada.
- Exercícios de leitura alimentam a dimensão `reading`; cloze alimenta `sentenceUse`; ambos usam identidade lexical do token e origem `gameSha256`/`dialogId`. A tela lista as 20 tentativas recentes do perfil. Resposta vazia não é persistida; tentativa revelada sem verificação não é projetada como resposta.
- `cargo test -p kotobaboy-storage --locked`: 30/30 passou; inclui migração, snapshot, isolamento por perfil, retry idempotente, colisão e evidência qualitativa.
- `npm run check` passou: 134 arquivos TS no controle de arquitetura, 9 testes de arquitetura, Angular 74/74, formatação, lint, rustfmt, Clippy e testes do workspace Rust; as três integrações live opcionais foram ignoradas por dependerem de servidores locais.
- `npm run build` passou: Angular production e Tauri Release locked. Aviso preexistente: `emulator.page.scss` 10,90 KiB para budget de 8 KiB.
- Tradução livre ainda não é pontuada automaticamente: rubricas semânticas e paráfrases permanecem pendentes, evitando tratar coincidência lexical como equivalência de sentido.

### EXP-12 - Desafio de escuta local (2026-12-03)

`/study` agora gera `audio-listening` a partir de uma palavra com kanji e leitura Lindera em dialogo explicitamente confirmado. Reutiliza o TTS local japones documentado pela API publica da feature emulator; o texto-fonte e o alvo ficam ocultos ate a revelacao. A resposta exata aceita katakana ou hiragana equivalente, e a tentativa imutavel projeta evidencias na dimensao `reading` do EXP-08. A migracao SQLite v13->v14 amplia o constraint de objective sem alterar tentativas anteriores. Cartoes preparados deste desafio usam tipo `audio`, com frente sem texto e acao para ouvir na revisao; indisponibilidade de voz nao bloqueia outros estudos.

- Validacao: `cargo test -p kotobaboy-storage --locked` passou 31/31, incluindo persistencia/projecao listening e schema v14; `npm run check` passou, arquitetura 135 TS/9 regras, Angular 75/75, Rust workspace completo, rustfmt, Clippy, lint e format. Tres integracoes live opcionais foram ignoradas por requererem servicos/modelo local.
- `npm run build` passou com Angular production e Tauri Release locked. Aviso existente: emulator.page.scss 10,90 KiB para budget de 8 KiB.
- QA manual de voz audivel/repeticao/cancelamento e fluxo visual permanece para o usuario; PC pode ficar mutado em testes automatizados.

**Decisao:** EXP-12 continua **PARCIAL**. Interpretacao livre com rubrica semantica, sentence builder, compreensao contextual, historico/midia em exportacao e dia SRS local com DST permanecem pendentes.


### EXP-12 - Sentence builder deterministico (2026-12-03)

`/study` inclui montagem de frase usando spans UTF-16 do Lindera sobre texto confirmado. A ordem dos blocos e embaralhada deterministicamente a partir da frase; controles move-up/down mantem acessibilidade de teclado. O check aceita somente a frase original (NFC/trim externo) e registra a resposta inteira, associando evidencias `sentenceUse` ao token de particula/conjugacao escolhido como foco. Texto acima de 4.000 codepoints, mais de 120 blocos ou spans ausentes/sobrepostos e rejeitado. Sem rubrica semantica ou nota de fluencia.

- `cargo test -p kotobaboy-storage --locked`: 32/32 passou; cobertura inclui registro sentence-builder em `sentenceUse`, migration v14->v15 e preservacao de tentativa audio-listening existente.
- `npm run check`: passou (arquitetura 135 TS, 9/9 regras, Angular 76/76, lint/format/rustfmt/Clippy/workspace Rust; 3 integracoes live opcionais ignoradas).
- `npm run build`: passou Angular production e Tauri Release locked; aviso preexistente de `emulator.page.scss` 10,90/8 KiB.
- QA manual do teclado, ordem de blocos, frase correta/incorreta e screen reader fica no guia local.

**Decisao:** EXP-12 permanece **PARCIAL**. Interpretacao livre com rubrica semantica, compreensao contextual, reprocessamento de tentativas/rubricas, export de midia/historico e dia SRS por fuso/DST seguem pendentes.
- Naquele checkpoint ainda nao havia gerador dedicado de vocabulario; ver a secao seguinte para a implementacao atual.
- Rollback: nao reduza user_version nem tente reverter migration. As migrations v14->v15 e v15->v16 recriam study_attempts dentro de transacao SQLite e copiam todas as colunas/eventos; mantenha o backup local antes de downgrade de binario.


### EXP-12 - Significado baseado no glossario local (2026-12-03)

`/study` ganhou o objetivo `vocabulary-meaning`. O gerador so oferece tokens presentes em uma entrada elegivel do glossario local, respeitando escopo da ROM e `excludeFromReview`; entrada especifica da ROM tem prioridade sobre entrada global. A rubrica aceita a traducao preferida e aliases, com comparacao exata apos NFC e trim externo. O snapshot registra a origem; ao gravar, Rust revalida em transacao se a entrada continua presente e igual. A evidência segue para a dimensao `Meaning` do EXP-08. Nao ha avaliacao semantica de sinonimos ou respostas livres.

- Migracao SQLite v15->v16 amplia o constraint de objetivo sem alterar tentativas existentes.
- Testes focados: `cargo test -p kotobaboy-storage --locked` passou 33/33; `npm test -- --watch=false` passou 77/77.
- `npm run check` passou: arquitetura 135 TS/9 regras, Angular 77/77, Rust workspace 97 passaram e 3 integracoes live opcionais ignoradas. `npm run build` passou Angular production e Tauri Release locked. Aviso preexistente: `emulator.page.scss` 10,90 KiB/8 KiB.
- QA manual: criar entrada de glossario para termo de dialogo confirmado, testar traducao preferida, alias e resposta livre diferente; confirmar historico, evidencia Meaning e rejeicao de snapshot se a entrada for alterada antes de salvar.

**Decisao:** EXP-12 permanece **PARCIAL**. Rubricas semanticas, compreensao contextual, exportacao de tentativas/midia e calendario local com fuso/DST seguem pendentes.


## Auditoria de retomada — 2026-12-03

O código atual confirma os follow-ups já registrados: `/study` tem cartões SRS, import/export de cartão, exercícios de cloze/leitura/listening/sentence builder/significado exato do glossário, tentativas com snapshot imutável e projeção atômica EXP-08 para leitura/uso da frase/significado. Texto de OCR precisa estar confirmado/corrigido para gerar exercício. Revisão funciona sem TTS/LLM.

A auditoria identificou lacunas que não devem ser mascaradas: interpretação livre e compreensão contextual não têm rubrica semântica aprovada; respostas não podem ser avaliadas por igualdade exata como se isso aceitasse paráfrases. O agendador usa intervalos de 86.400 segundos em UTC, sem calendário local/DST. Tentativas/rubricas não têm reprocessamento ou export próprio, e mídia não é empacotada. Nenhuma avaliação semântica automática será acrescentada sem rubrica/fonte revisável que evite afirmar correção indevida.

Validação do workspace atual: `npm run check` PASS (180 TypeScript, 9/9 regras de arquitetura, lint/format, 162 testes Angular e Rust fmt/Clippy/workspace tests; dois testes live Ollama ignorados); `npm run build` PASS (Angular production e Tauri Release locked). Aviso não bloqueante do SCSS: 11,63/8 KiB. QA visual de criação/revisão, teclado/screen reader e import real no Anki permanece reservado para a rodada manual final. EXP-12 permanece PARCIAL.

## Exportação local de tentativas — 2026-12-06

`/study` agora exporta em JSON até as 100 tentativas mais recentes do perfil selecionado, buscando a janela limitada pelo comando existente. A exportação básica contém objetivo, resposta, resultado, identidade lexical e horário, mas omite identificador de evento/perfil, snapshots, hash da ROM e ID do diálogo. Uma opção desmarcada por padrão inclui snapshots do exercício e rubrica, hash e ID do diálogo para recuperação/reprocessamento manual; o arquivo é gerado localmente no WebView e não é enviado a serviços externos. O limite é declarado no manifesto.

Teste unitário cobre formato, omissão padrão de dados de origem/IDs, inclusão apenas após opt-in e limite de 100. Validação: o teste focado passou 3/3; `npm run check` passou com arquitetura 211 TypeScript, 9/9 testes arquiteturais, Prettier, ESLint, Angular 198/198, rustfmt, Clippy `-D warnings` e 134 testes Rust (3 integrações live opcionais ignoradas). `npm run build` passou Angular production e Tauri Release. Permanece o aviso de budget já existente de `emulator.page.scss` (11,63 KiB/8 KiB).

GitHub Actions Windows [47676205214](https://github.com/ErickG123/KotobaBoy/actions/runs/47676205214) passou para `3b311fe0ca7af39fa53a3e435032dda70d5a8cd9`, incluindo validação frontend/Rust, release, pacote NSIS e smoke de instalação/startup schema 27.

EXP-12 continua PARCIAL: não foi criada avaliação semântica automática nem reprocessamento de tentativas com rubrica nova; ambas exigem critérios pedagógicos revisáveis. O fuso/DST do dia SRS, exportação de mídia e QA visual/manual também permanecem abertos.

## Agenda SRS por dia civil do perfil — 2026-12-06

O agendador agora soma intervalos como dias civis no fuso IANA salvo no perfil, em vez de adicionar sempre blocos fixos de 86.400 segundos. A regra mantém o mesmo horário local quando esse horário existe; para horários inexistentes no salto de primavera, avança até o primeiro minuto local válido; para horários ambíguos no retorno do relógio, escolhe a primeira ocorrência. A nota “de novo” continua com intervalo real de 10 minutos. O algoritmo passa a `kotobaboy-sm2-4grade-local-day-v2`; versões v1 já gravadas nos eventos antigos permanecem legíveis, e o cartão informa a versão do evento mais recente.

Não foi necessária migration SQLite: o fuso já é salvo em `learning_profile_settings` e `study_review_events` já persiste `algorithm_version`. A validação do fuso agora exige um identificador reconhecido por `chrono-tz`; o pacote de timezone fica embutido no build, sem consulta de rede em runtime.

Testes de storage cobrem uso do fuso persistido, mudança de primavera (23 horas), retorno de outono (25 horas), hora local inexistente, escolha em hora ambígua, rejeição de zona inválida, saturação de overflow e manutenção dos 10 minutos. `cargo test -p kotobaboy-storage --locked` passou (60/60) e `cargo clippy -p kotobaboy-storage --all-targets --locked -- -D warnings` passou. Validação completa posterior: `npm run check` passou com arquitetura em 227 arquivos TS, testes arquiteturais 9/9, Angular 220/220, Prettier/ESLint/rustfmt/Clippy e 134 testes Rust ativos; três testes live opcionais foram ignorados. `npm run build` passou Angular production e Tauri Release locked. Permanece o warning conhecido de `emulator.page.scss` em 11,98 KiB para budget de 8 KiB.

EXP-12 continua **PARCIAL** por rubrica semântica revisável, reprocessamento de tentativas, exportação de mídia e QA visual/teclado/Anki. Esta implementação fecha apenas a pendência de calendário local/DST do agendador SRS.

## Suspensão e arquivo reversíveis de cartões — 2026-12-06

SQLite v29 adiciona `suspended_at` e `archived_at` sem recriar a tabela ou remover revisões anteriores. Suspender tira o cartão da agenda até retomada; arquivar o tira da revisão e dos pacotes de cartões ativos. Ambos podem ser revertidos na seção “Cartões do perfil”; os eventos de revisão continuam no histórico e cartões inativos não podem receber nova nota. A migration verifica tabela/colunas existentes para tolerar bancos de backup/staging e respeita o schema até v29.

O storage passou 62/62, incluindo migration v28→v29 com preservação do registro, suspensão/retomada, arquivamento/restauração, rejeição de revisão enquanto inativo e preservação do evento SRS. Os utilitários Angular focados passaram 6/6, cobrindo filtragem de cartões ativos sem mutação. Validação posterior: `npm run check` passou com arquitetura 231 TypeScript, testes arquiteturais 9/9, Angular 225/225, rustfmt/Clippy e 141 testes Rust ativos (três integrações live opcionais ignoradas); `npm run build` passou Angular production e Tauri Release locked. Warning SCSS conhecido: `emulator.page.scss` 11,98/8 KiB. O parser do `scripts/smoke-nsis-ci.ps1` passou; smoke NSIS/install/startup schema v29 e CI para esta migration ainda aguardam publicação. QA visual/teclado da gestão do baralho segue manual. Não há exclusão física de cartão nesta mudança.
