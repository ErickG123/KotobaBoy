# Execucao da expansao KotobaBoy 2.0

Atualizado em 2026-12-03. O escopo completo e os prompts ficam neste diretorio; resultados tecnicos estao no relatorio EXP-00.

## Gate atual

| Fase | Status | Evidencia / pendencia |
|---|---|---|
| EXP-00 — runtime | PARCIAL | CPAL, OCR live, sessão de 15 minutos e áudio audível confirmado pelo usuário. Desktop durante OCR, controles/dispositivo desconectado, inspeção visual e baseline pareado ainda sem QA/evidência. |
| EXP-01 — experiência de emulação | EM ANDAMENTO | Velocidade, frame advance, rewind limitado, quick resume, cinco slots, import/export .kbst, atalhos, perfis/gamepad capture, filtros e galeria local com ordenar/exportar/excluir implementados. Calibração avançada de eixos e QA manual faltam; ver relatório KB-EXP-01. |
| EXP-01A | PARCIAL | WebM local sem áudio e cheats mGBA integrados; falta A/V, efeito de gameplay e QA manual. Ver relatório KB-EXP-01A. |
| EXP-02 | PARCIAL | Detector heurístico opt-in integrado ao OCR; sem corpus rotulado ou métricas. Ver relatório KB-EXP-02. |
| EXP-03 | PARCIAL | OCR Lab local com múltiplas regiões; sem CER/holdout, comparação de providers ou glifos. Ver relatório KB-EXP-03. |
| EXP-04 | PARCIAL | Perfis OCR declarativos locais por hash e JSON v1; memória/tiles indisponíveis no runtime. Ver relatório KB-EXP-04. |
| EXP-05 | PARCIAL | Schema SQLite v6 e glossário local global/por jogo com conflito de escopo, aliases, leitura, tradução preferida, import JSON validado/transacional, export e opt-in na tradução local. Cache incorpora termos aplicados. Comparação de providers, estilos, revisão/rollback e integração da blacklist pendentes; ver KB-EXP-05. |
| EXP-06 | PARCIAL | Base de afirmações locais por jogo com evidência e origem, retrieval opt-in por sessão/cursor de diálogo com orçamento de contexto. Sem branch de save state, speaker profiles, revisão/merge ou garantia absoluta antisspoiler; ver KB-EXP-06. |
| EXP-07 | PARCIAL | Preferência local de ajuda 0–4: texto original, furigana seletivo, vocabulário, gramática, tradução/contexto; conteúdo e controles de tradução ficam ocultos em níveis inferiores. Sem eventos de revelação, adaptação por conhecimento ou perfis por jogo; ver KB-EXP-07. |
| EXP-08 | PARCIAL | Schema v8 com perfis de estudante isolados, itens com chave de sentido e log idempotente; projeção determinística qualitativa em cinco dimensões ignora exposição passiva. Sem correção/remoção de eventos, export ou integração de SRS/revelações; ver KB-EXP-08. |
| EXP-09 | PARCIAL / EM IMPLEMENTAÇÃO | Grammar Lab com análise morfológica, spans UTF-8/UTF-16 e regras candidatas; caderno local e export JSON. Faltam cobertura ampla, perfil de falante, import e QA manual; ver `KB-EXP-09-advanced-grammar.md`. |
| EXP-10 | PARCIAL | Legenda DOM e bilíngue com Alt+T, TTL, preferências locais por jogo e bloqueio por sessão/texto/assistência. Sem tooltip/furigana, overlay arrastável, frame ID ou captura visual exportável; ver `KB-EXP-10-translation-overlay.md`. |
| EXP-11 | PARCIAL | TTS Web Speech com vozes japonesas locais, controles de velocidade/repetição/volume, listening challenge, shadowing consentido e ducking gradual. Sem export/cache e QA com voz/dispositivo real; ver KB-EXP-11. |
| EXP-12 | PARCIAL | Snapshot histórico de 2026-12-03. Atualização de 2026-12-06: calendário SRS por dias civis/DST e estados reversíveis de suspensão/arquivo (schema v29) estão implementados e passaram localmente `npm run check` (Angular 225/225, Rust 141 ativos) e `npm run build`; confira `docs/development/acceptance-matrix.md` e `KB-EXP-12-interactive-exercises.md`. Smoke/CI v29, rubrica semântica revisável, reprocessamento, mídia e QA manual permanecem pendentes. |
| EXP-12A | PARCIAL | KanjiVG local fixado/verificado, Canvas responsivo, guia, reduced motion, feedback geometrico aproximado e export SVG/PNG local; integracao de escrita com EXP-08/flashcards e revisao humana pendentes; tentativas sao salvas explicitamente por perfil. QA no guia. |
| EXP-13 | PARCIAL | Eventos persistidos agregados, filtros, cursor estável, notas/bookmarks por perfil e export JSON/CSV/Markdown. Sem eventos runtime/save/rewind, branches, tombstones ou replay; ver KB-EXP-13. |
| EXP-14 | PARCIAL | Análise limitada do corpus capturado/corrigido, cobertura por perfil e ranking explicável por objetivo implementados e validados; ver KB-EXP-14. Persistência de snapshots, senses/JLPT/gêneros e QA visual/manual pendentes. |
| EXP-15 | PARCIAL | Companion `/companion` consulta dicionário, gramática, ocorrências e notas locais; sem modelo conversacional, streaming ou histórico persistido; ver KB-EXP-15. |
| EXP-16 | PARCIAL | `/developer-studio` opt-in amostra status real do runtime, áudio e OCR; export redigido; memória/tiles/IPC/profilers indisponíveis no adapter atual; ver KB-EXP-16. |
| EXP-17 | PARCIAL | `/component-manager` mostra estados reais de componentes e leitura limitada de bancos/capturas/cache; instalar/atualizar/remover indisponível sem catálogo/transação verificados; ver KB-EXP-17. |
| EXP-18 | PARCIAL | `/extensions` cataloga providers internos/declarativos e limita Ollama a consulta explícita de loopback; plugins externos permanecem bloqueados sem sandbox; ver KB-EXP-18. |
| EXP-19 | PARCIAL | `/analytics`, schema 11, métricas por perfil/período/jogo, metas diárias e export local; dimensões sem evidência omitidas. Ver KB-EXP-19. |
| EXP-20 | PARCIAL | `/backups` snapshot/preview e restore SQLite apos confirmacao, validacao em staging, migracao e copia pre-restore preservada. Arquivos externos, Portable Mode, retencao e Offline Mode global pendentes; ver KB-EXP-20. |
| EXP-20A | PARCIAL / BLOQUEADA | Pacote manual v2 de cartões e janela Tauri `companion` somente leitura com estado OCR limitado, tokens via análise local, revisão stale guard e fechamento independente. Sem mobile/PWA ou sync de histórico/revisões; QA de monitores/DPI pendente. Ver KB-EXP-20A. |
| EXP-21 | PARCIAL | Fontes TXT e PNG locais, hash, OCR/NLP sem jogo, histórico explícito de snapshot textual por perfil e posição do leitor (schema 19); sem salvar a imagem original ou integração de cards/tradução. Ver KB-EXP-21. |
| EXP-21A | PARCIAL | TXT/PNG/PDF/CBZ e texto EPUB local; EPUB limitado a ZIP 64 MiB/2.000 entradas, 50 capítulos/32 MiB e 200.000 caracteres, com spine/ruby e sem recursos externos. PDF até 50 páginas/64 MiB; CBZ até 500 entradas/50 PNG-JPEG/64 MiB, sem extração. OCR/regiões/posição por perfil disponíveis; QA de WebView/OCR/acessibilidade pendente. Ver KB-EXP-21A. |
| EXP-21B | BLOQUEADA | Snes9x restringe uso comercial e bsnes é GPLv3; nenhum core/ABI foi validado. Ver KB-EXP-21B. |
| EXP-21C | BLOQUEADA | melonDS GPLv3; firmware/telas/touch/core ainda sem validação. Ver KB-EXP-21C. |
| EXP-22 | PARCIAL | Retomada 2026-12-03: `npm run check` e `npm run build` passaram; Angular 113/113, arquitetura 147 arquivos/9 regras, worker OCR venv 4/4 e fixture sintética 1/1. QA manual/áudio nesta build, soak pareado, instalação limpa/upgrade e CI remoto pendentes. Ver KB-EXP-22. |
| EXP-23 | BLOQUEADA | Sem gates QA/recovery/licença completos; sem release ou publicação. Ver KB-EXP-23. |

> Esta tabela preserva um snapshot do roadmap atualizado em 2026-12-03. Para status corrente, use `docs/development/status.md` e `docs/development/acceptance-matrix.md`; os adendos datados abaixo registram as alterações posteriores.

## Validacoes recentes

### Revalidação após adoção de CPAL — 2026-12-02

- Corrigido o lint de `audio-engine` (`as_chunks`) e formatado `settings.page.html`; Clippy, rustfmt, Prettier, ESLint, verificações de arquitetura e testes arquiteturais passaram.
- Testes Angular passaram 21/21. Workspace Rust passou com 45 testes e 3 integrações opcionais ignoradas; Python OCR passou 3/3.
- mGBA Release/CTest passou 1/1; `npm run build` concluiu Angular production e Tauri Release locked.
- Teste live atual passou: Manga OCR cold 6.162 s/warm 281 ms durante 363 frames (58.90 FPS); callback consumiu 296.736 PCM frames, nenhum frame descartado, 5.119 underruns e fila limitada a 2.128/16.384. O cancelamento real também passou. A primeira falha revelou que a fixture de áudio perdia o tom após o envelope expirar; ela agora mantém volume sustentado. Uma falha posterior revelou cancelamento perdido durante a gravação de captura; a geração agora é capturada antes dessa preparação.
- O callback ativo não comprova audibilidade. Confirmação humana e inspeção visual falharam em ser obtidas: Computer Use não conectou ao pipe nativo em duas tentativas. Controles no desktop, desconexão de dispositivo, sessão prolongada e benchmark pareado continuam sem evidência. EXP-00 continua PARCIAL; EXP-01 e posteriores permanecem bloqueadas.

- Arquitetura: `npm run check:architecture` passou (33 arquivos); `npm run test:architecture` passou (9/9); `npm run lint` passou.
- Frontend: `npm test -- --watch=false` passou (21/21); `npm run format:check` passou depois de formatar os dois arquivos TS alterados; bundle Angular de producao passou.
- Rust: `cargo fmt --all -- --check`, `cargo check -p kotobaboy-desktop --locked`, Clippy (`-D warnings`) e `cargo test --workspace --locked` passaram (41 testes; 3 integracoes opcionais ignoradas).
- Audio PCM: contrato e comando Tauri tipados; contadores monotônicos de producao, drenagem pela leitura Tauri, amostras nao silenciosas e descartes, com ocupacao/capacidade da fila; live OCR/emulacao verificou que os contadores avancam e a fila fica limitada.
- Python OCR: testes do worker passaram 3/3 fora do sandbox (as fixtures temporarias do Windows nao puderam ser gravadas dentro dele).
- Medicao live: `scripts/measure-live-ocr.ps1` compila e executa o teste cold+warm e amostra o working set/CPU do processo cargo/teste/Python a cada 150 ms; logs temporarios ficam em `target/`.
- Build: `npm run build` passou, incluindo Angular production e Tauri release locked.
- OCR concorrente: Manga OCR local real concluiu cold e warm requests com fixture homebrew. Na ultima medicao: cold 6,363 s; 379 frames em 6,36 s (59,55 FPS); warm 365 ms; 644.437 PCM frames produzidos, 641.156 drenados, zero descartados; fila 3.281/32.768; working set agregado cargo/teste/Python 819,3 MiB. Uma execucao separada ultrapassou o timeout de 90 s apos carregar o modelo, entao o desempenho varia com a carga. Sem playback fisico ou comparacao pareada; ver relatorio.

## Para liberar a proxima fase

1. Abrir o desktop e confirmar audio audivel em uma ROM homebrew autorizada; testar volume, mute, pausa/retomada e encerramento/troca de ROM.
2. No desktop, rodar OCR real durante o jogo e confirmar visualmente que a janela permanece responsiva enquanto video, input e audio continuam ativos.
3. Testar fechamento/troca/reabertura da mesma ROM durante OCR e validar que resposta antiga nao substitui resultado da nova sessao.
4. Coletar frame time, underruns, CPU/RSS, sessao prolongada e baseline comparavel; FPS e cold OCR foram medidos apenas durante esta execucao concorrente, sem par de baseline.
5. Repetir inspecao visual quando o pipe de Computer Use estiver disponivel.

As fases dependentes nao devem ser iniciadas em paralelo antes de o gate EXP-00 estar aprovado conforme as regras do pacote.

## Atualização ao interromper — 2026-12-02

O caminho Web Audio via Tauri descrito nas evidências anteriores foi substituído por saída nativa CPAL. `cargo check --workspace --locked` e `cargo test --workspace --locked` passaram com o novo crate (`44` testes passaram; `3` integrações opcionais ignoradas; `audio-engine` 3/3). Angular passou 21/21, lint e verificações de arquitetura passaram. Clippy falhou na regra `chunks_exact_to_as_chunks` em `crates/audio-engine/src/lib.rs`; `npm run format:check` falhou apenas em `settings.page.html`. O bundle Angular de produção foi gerado, mas o usuário solicitou parar sem concluir o build Tauri Release. O teste live de OCR não foi repetido com CPAL; as medições anteriores são da implementação Web Audio. A confirmação auditiva e demais itens manuais/benchmark seguem pendentes. Consulte [PENDENCIAS.md](PENDENCIAS.md) e o adendo no relatório EXP-00.

### Retomada EXP-01A a EXP-03 — 2026-12-02

- EXP-01A: gravação WebM limitada sem áudio, cheats locais via API nativa mGBA, pacotes `.kbc`, perfis por hash e backup SRAM antes de ativar. Status parcial porque áudio/A-V e QA real não foram implementados/verificados.
- EXP-02: heurística opt-in por região, 4 Hz, contraste/estabilidade, dedupe por sessão e acionamento do OCR. Status parcial sem corpus rotulado, métricas e calibração visual.
- EXP-03: OCR Lab separado com importação local, seleção de até 32 regiões em coordenadas originais, prévia de preprocessamento, OCR sequencial e correção temporária. Status parcial sem providers alternativos, CER/holdout ou banco de glifos.
- EXP-04: Studio com CRUD e JSON declarativo OCR v1 por SHA exato; import validado e pré-visualizado; memória/tiles permanecem indisponíveis. Status parcial sem hooks, fixture runner ou catálogo comunitário.
- `npm run check` passou: arquitetura 59 arquivos/9 testes; Angular 36 testes; Rust 64 testes e 3 integrações locais ignoradas; lint, formato, rustfmt e Clippy.
- `npm run build` passou (Angular production + Tauri Release locked), com aviso de orçamento de estilos de `emulator.page.scss` em 9,64 KiB/8 KiB. mGBA Release/CTest passou 1/1 e OCR worker Python 3/3.
- EXP-00 e EXP-01 continuam parciais. QA manual solicitado para o final continua pendente. Consulte os relatórios `KB-EXP-01A` a `KB-EXP-04`.

## Organizacao documental

O material de entrada foi organizado em `docs/roadmap/expansao/`: indice, regras, retomada, modelo de relatorio, matrizes Markdown/CSV e prompts. O README da raiz aponta para o indice. Os documentos e prompts originais foram preservados no repositorio sob `docs/`.

### Revalidacao EXP-01 apos captura de eixo - 2026-12-02

Perfis por ROM/dispositivo agora persistem bindings de botao, eixo e deadzone. A captura de eixo exige uma transicao de movimento, salva direcao/eixo, troca conflitos e pode ser cancelada com Escape. Galeria inclui ordenacao, export local e exclusao confirmada; estados `.kbst` podem ser importados/exportados com validacao. `npm run check` passou (25 testes Angular, 57 Rust, 3 integracoes Rust opcionais ignoradas, arquitetura 40 arquivos/9 testes, lint, formatacao, rustfmt e Clippy). Python OCR 3/3 e build Angular production + Tauri release passaram. EXP-01 segue parcial por QA de UI/gamepad real e renomeacao de slots. EXP-00 segue parcial e fases dependentes nao foram iniciadas.

### Validacao EXP-05 — 2026-12-02

`npm run check` passou: arquitetura 64 arquivos TypeScript/9 testes, Angular 38/38, Rust 68 testes passaram e 3 integrações live opcionais foram ignoradas; lint, formato, rustfmt e Clippy passaram. `npm run build` passou com Angular production e Tauri Release locked. Aviso Angular conhecido: `emulator.page.scss` 9,64 KiB, limite 8 KiB. Relatório `KB-EXP-05-translation-memory.md`.

### Validação EXP-06 — 2026-12-03

`npm run check` passou: arquitetura 67 arquivos TypeScript/9 testes, Angular 38/38, Rust 69 testes passaram e 3 integrações live foram ignoradas; lint, formato, rustfmt e Clippy passaram. `cargo check -p kotobaboy-desktop --locked` e `npm run build` passaram com Tauri Release. O aviso do orçamento de estilos do emulador permanece. QA visual manual fica para o final. Ver `KB-EXP-06-context-engine.md`.

### Validação EXP-07 — 2026-12-03

`npm run check` e `npm run build` passaram. Resultados: arquitetura 67 arquivos TypeScript/9 testes, Angular 39/39, Rust 69 testes passaram e 3 integrações opcionais ignoradas, lint/format/rustfmt/Clippy e Tauri Release. O orçamento SCSS do emulador excede em 1,64 KiB; sem falha de build. Ver `KB-EXP-07-progressive-assistance.md`.

### Validação EXP-08 — 2026-12-03

`npm run check` passou após remover o único aviso de lint: arquitetura em 70 arquivos/9 regras, Angular 39/39, rustfmt, Clippy com `-D warnings` e testes Rust do workspace; 3 integrações live opcionais foram ignoradas por dependerem de serviços/modelos locais. `npm run build` passou com bundle Angular e Tauri Release locked. O aviso SCSS existente do emulador permanece (9,64 KiB/8 KiB). QA manual visual e fluxo completo de áudio/OCR permanecem para a rodada do usuário. Ver `KB-EXP-08-knowledge-engine.md`.

### Auditoria EXP-09 — 2026-12-03

Motor atual é Lindera/IPADIC no crate `japanese-nlp`, com offsets UTF-8/UTF-16 e dicas de partículas. A EXP-09 adiciona catálogo versionado e analisador conservador alinhado aos limites morfológicos, Grammar Lab para texto arbitrário, decomposição, explicações e caderno local com busca, edição, favoritos e export JSON. Ainda faltam cobertura de contrações/dialetos e formas avançadas, comparações estruturadas, perfil de falante, import, corpus rotulado, métricas e QA visual. Não há métrica de precisão/recall disponível; ver relatório `KB-EXP-09-advanced-grammar.md`.

### Validação EXP-10 — 2026-12-03

Legenda DOM opcional renderiza por cima do stage sem compor no canvas. Resultado exige ROM, sessão, geração de captura, texto atual, TTL e assistência nível 4. Preferências são locais por SHA da ROM; modo padrão desligado; modo bilíngue, posição, opacidade, tamanho, largura, duração e atalho Alt+T disponíveis. `npm run check` passou com 79 arquivos TypeScript/9 regras, Angular 42/42, Rust workspace 74 passaram/3 integrações live opcionais ignoradas; lint, rustfmt e Clippy passaram. `npm run build` passou Angular production e Tauri Release. Aviso SCSS de `emulator.page.scss` aumentou para 10,72 KiB/8 KiB. Captura de screenshot/gravação permanece canvas bruto; não há opção de screenshot com overlay nesta fase. QA visual, DPI/fullscreen e sessão real ficam para a rodada do usuário. Ver `KB-EXP-10-translation-overlay.md`.

### Validacao EXP-11 — 2026-12-03

`npm run check` passou (arquitetura 83 arquivos TS, testes arquiteturais 9/9, Angular 46/46, Rust workspace 74 passaram/3 integrações opcionais ignoradas, lint/formato/rustfmt/Clippy). `npm run build` passou com Angular production e Tauri Release locked. TTS usa somente vozes japonesas que o WebView reporta como locais; disponibilidade, audibilidade e microfone aguardam QA do usuário. Listening challenge, shadowing consentido e ducking gradual estão integrados; export/cache de waveform não estão implementados. O aviso SCSS continuou em 10,72 KiB/8 KiB.

#### Revalidação EXP-11 — 2026-12-03

Corrigida corrida de callbacks tardios de utterances canceladas; limites de repetição/atraso e leitura segura das preferências foram cobertos por testes. Testes focados passaram 8/8. `npm run check` passou (130 arquivos TS, arquitetura 9/9, Angular 67/67, Rust 89/3 integrações opcionais ignoradas, lint/format/rustfmt/Clippy). `npm run build` passou Angular production e Tauri Release locked. Aviso atual do emulador: 10,90 KiB/8 KiB. QA de voz audível, microfone e ducking real continua pendente; PC pode permanecer mutado para testes automatizados. CI remoto não foi verificado nesta revalidação. Ver KB-EXP-11.

### Revalidação EXP-12 — 2026-12-03

Adicionada listagem por perfil de até 5.000 cartões para exportar conteúdo em JSON versionado, CSV UTF-8 ou TSV de três campos para import manual no Anki. Pacotes JSON validados (10 MiB/5.000 itens) são importados transacionalmente; duplicatas são consolidadas e agenda/histórico do destino não são alterados. Testes focados: storage 27/27 e utilitários de export 3/3. `npm run check` passou (132 arquivos TS, arquitetura 9/9, Angular 70/70, Rust 91 passaram/3 integrações opcionais ignoradas, lint/formato/rustfmt/Clippy); `npm run build` passou Angular production e Tauri Release locked. Aviso SCSS 10,90 KiB/8 KiB.

#### Exercícios de lacuna e proveniência — 2026-12-03

Schema v12 marca `correction_confirmed` somente quando o usuário salva explicitamente a correção no histórico; migração mantém registros anteriores não confirmados. `/study` lista até 100 fontes confirmadas e chama Lindera local para cloze de partícula/forma conjugada ou leitura de kanji, com offset UTF-16. Cloze aceita resposta exata após NFC/trim; leitura aceita a forma dicionarizada em katakana ou sua equivalência em hiragana. A página permite preparar cartão vinculado à captura. Exercício e resposta ficam na memória. Testes focados: storage 28/28 e gerador 4/4. `npm run check` passou (134 TS, arquitetura 9/9, Angular 74/74, Rust 92 passaram/3 integrações opcionais ignoradas); `npm run build` passou Angular production e Tauri Release. Dificuldade não estimada. Restam interpretação livre, sentence builder, leitura contextual, listening, rubrica semântica, persistência de tentativas, integração EXP-08, timezone e QA manual. Ver KB-EXP-12.

#### Tentativas persistidas e projeção de conhecimento — 2026-12-03

Schema v13 adiciona `study_attempts` com snapshots imutáveis do exercício e da rubrica. Respostas verificadas são registradas por perfil junto com evidência `answer` de EXP-08, atomicamente e por `eventId` idempotente. Leitura de kanji atualiza dimensão `reading`; cloze atualiza `sentenceUse`. A origem deve ser o texto corrigido explicitamente confirmado, ainda igual ao salvo. `/study` lista as 20 tentativas recentes locais. `cargo test -p kotobaboy-storage --locked` passou (30/30), incluindo migração v12, conflito de ID, isolamento e deduplicação. `npm run check` passou (134 TS, arquitetura 9/9, Angular 74/74, formatação/lint/rustfmt/Clippy/workspace Rust; 3 integrações opcionais ignoradas). `npm run build` passou Angular production e Tauri Release locked; aviso SCSS existente 10,90/8 KiB. Tradução livre, rubrica semântica e QA manual continuam pendentes.


## Revalidação EXP-09 — 2026-12-03

A cobertura do Grammar Lab foi ampliada com candidatos morfológicos para ば/たら/なら/と, volitiva, causativa, contração de ている, intenção つもり e expectativa べき, além de comparações curadas apresentadas na UI. Testes NLP 12/12, lint/arquitetura/Angular e workspace Rust passaram (npm run check; 89 testes Rust, 3 integrações opcionais ignoradas). Consulte KB-EXP-09-advanced-grammar.md; a fase continua PARCIAL até cobertura/corpus e revisão humana.


## Revalidação EXP-10 — 2026-12-03

A legenda agora tem contraste alto e restauração de todas as preferências por ROM. Normalização e testes verificam dados inválidos, limites e isolamento. npm run check passou (Angular 63/63, arquitetura 129 arquivos/9 regras e Rust workspace 89, com três integrações opcionais ignoradas); npm run build passou Angular/Tauri Release. Tooltip, furigana na camada, arraste, captura opt-in e QA visual permanecem pendentes. Ver KB-EXP-10-translation-overlay.md.


### EXP-12 vocabulary-meaning ? 2026-12-03

O exerc?cio local usa apenas tradu??o preferida e aliases de entrada aplic?vel ao jogo, sem inventar equival?ncias sem?nticas. A persist?ncia confirma em transa??o que o gloss?rio n?o mudou e projeta evid?ncia `Meaning`. Migra??o v15?v16 preserva tentativas existentes. `npm run check` passou (135 TS, arquitetura 9/9, Angular 77/77, Rust workspace 97 passados/3 integra??es live opcionais ignoradas); `npm run build` passou Angular production e Tauri Release locked. Storage 33/33. Aviso existente: SCSS 10,90/8 KiB. Guia atualizado; teste manual do fluxo visual segue pendente.


### EXP-12A export local — 2026-12-03

SVG/PNG de tracos do usuario, sem incluir referencia, exportados localmente com limite/validacao de coordenadas. `npm run check` passou (135 TS, arquitetura 9/9, Angular 79/79, Rust workspace 97 passaram/3 integracoes live opcionais ignoradas); `npm run build` passou Angular production e Tauri Release locked. Aviso SCSS 10,90/8 KiB. QA real permanece no guia. Persistencia e evidencias de escrita seguem pendentes.

### EXP-12A persistencia opcional — 2026-12-03

Schema v17 e comandos locais salvam/listam/apagam tentativas por perfil e kanji, validando limites e mantendo privacidade; apagar perfil remove as tentativas associadas. `npm run check` passou: arquitetura 138 TS/9 regras, Angular 79/79, Rust workspace 99 passados/3 integracoes live opcionais ignoradas. O build Release passou apos este checkpoint: Angular production e Tauri Release locked. Nao ha projecao Writing em EXP-08; amostra humana/QA continuam pendentes.
