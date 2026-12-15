# Pendências de execução — KotobaBoy 2.0

Atualizado em 2026-12-12. O panorama inicial abaixo é um snapshot histórico; os adendos datados ao final e `docs/development/acceptance-matrix.md` refletem revalidações posteriores. Itens não auditados não significam capacidade ausente.

## Retomada atual — código avançado com QA adiado

- EXP-00 segue PARCIAL. O usuário confirmou áudio audível nos testes. Restam verificação visual e dos controles no app, desconexão de dispositivo e benchmark pareado. GitHub Actions passou no SHA `a0dc683` (run `47318048867`), mas isso não substitui QA local/hardware.
- EXP-01 segue PARCIAL por QA físico/visual; renomeação de slots e calibração avançada de eixos foram implementadas localmente nesta retomada.
- EXP-01A segue PARCIAL: WebM local sem áudio e cheats por API mGBA estão implementados; áudio A/V e validação de resultado/playback aguardam implementação/QA.
- EXP-02 segue PARCIAL: heurística de estabilidade de região e OCR integrado, agora com contadores de candidatos/ignorados/amostras adiadas e latência; sem corpus rotulado ou precisão/recall.
- EXP-03 segue PARCIAL: OCR Lab com CER por referência manual e export JSON sem imagem; sem corpus holdout autorizado, providers alternativos, benchmark real ou aprendizado de glifos.
- EXP-04 segue PARCIAL: perfis OCR declarativos locais por SHA podem ser aplicados manualmente ao OCR Lab, com escala de coordenadas nativas e pré-processamento por região. Leitura de memória/tiles/hooks indisponível; sem fixture runner ou catálogo comunitário.
- EXP-05 segue PARCIAL por QA visual: schema v20 guarda variantes natural/literal/explicativa em histórico humano append-only com rollback; precedência humana exige ROM/texto/contexto exatos. Busca aproximada local é apenas sugestão manual, sem autoaplicação. `excludeFromReview` filtra o gerador de exercícios de vocabulário sem apagar diálogos. Provider remoto continua não aplicável sem aprovação.
- EXP-11 segue PARCIAL: a revalidação corrigiu callbacks de fala tardios e testou limites de repetição/atraso; falta QA manual de voz audível, fluxo de microfone, ducking real e requisitos de export/cache não suportados pela API Web Speech.
- EXP-12 segue PARCIAL: exporta/importa cartões e exercícios locais; agenda SRS v2 usa dias civis no fuso IANA do perfil com regras DST determinísticas; schema v29 implementa suspensão/retomada e arquivo/restauração reversíveis, preservando eventos. Ainda faltam rubrica humana para interpretação/contexto, reprocessamento de rubrica, mídia e QA de teclado/Anki/áudio.
- EXP-14 segue PARCIAL: análise local de amostra capturada limitada a 100 diálogos/20.000 caracteres; cobertura por perfil via lema+leitura e ranking explicável. Snapshot JSON versionado exporta após confirmação e pode ser reaberto por import limitado somente para consulta; não altera perfil/ranking nem fica retido no app. SenseKey/JLPT/gêneros confiáveis, métricas do jogo inteiro, avaliação pedagógica e QA manual continuam pendentes; ver `KB-EXP-14-game-difficulty.md`.
- EXP-15 segue PARCIAL: `/companion` consulta localmente dicionário/gramática/contexto; chat Ollama opt-in é loopback-only com preview e confirmação de envio, stream/cancel/timeout limitados e histórico local opcional independente. Os testes live de tradução runtime com `qwen2.5:3b` passaram 2/2, mas não exercitam o chat nem UI. QA de consentimento/privacy/cancel instalado e avaliação rubricada continuam pendentes; ver `KB-EXP-15-kotoba-companion.md`.
- EXP-16 segue PARCIAL: `/developer-studio` amostra por opt-in status nativo de runtime, áudio e OCR (1 Hz, 60 itens), com export JSON redigido. Memory Explorer, tiles/sprites/paletas, hooks, frame inspector, CPU/RSS, IPC trace e CER seguem indisponíveis até APIs/corpus verificáveis; ver `KB-EXP-16-developer-studio.md`.
- EXP-17 segue PARCIAL: `/component-manager` lista status e versões disponíveis, mede bancos/capturas/cache em caminhos fixos com scan raso limitado sem symlink-following. Sem catálogo confiável, transação de install/update/remove, pacote OCR autônomo, medição completa de recursos ou cleanup; ver `KB-EXP-17-component-manager.md`.
- EXP-18 segue PARCIAL: `/extensions` lista e mede saúde dos providers internos/declarativos. Ollama fica em loopback e só é consultado por clique; execução de plugins de terceiros permanece bloqueada até sandbox Windows, limites e host mediation verificáveis; sem SDK/manifestos executáveis ou permissões revogáveis; ver `KB-EXP-18-extension-system.md`.
- Revalidação atual: `npm run check` passou com arquitetura 233 TypeScript/9 regras, Angular 229/229 e Rust 141 ativos (3 integrações live opcionais ignoradas pelo comando padrão); `npm run build` passou Angular production e Tauri Release locked. Aviso SCSS do emulador: 11,98/8 KiB. GitHub Actions `47694056053` passou package/install/startup smoke com schema v29; `47695580785` passou validação remota do importador de snapshots. QA manual/instalado, upgrade sobre instalação existente e gates físicos permanecem.
- A pedido do usuário, inspeção manual, visual e física fica para o fim da implementação. Esses gates continuam PARCIAIS e não são considerados aprovados.
- EXP-13 recebeu metadados de captura, slot salvo e retrocesso (schema v26), filtro por sessão e grupos sessão/dia. Cada slot conserva os dez snapshots mais recentes; a timeline pode voltar a uma referência retida após validar ROM, arquivo e KBST2, protegendo antes o estado atual em backup rotativo de três gerações. Imagens/bytes de save não entram na timeline; branches/replay reais, links de mídia, ordenação subsegundo e QA de instalação/manual continuam pendentes. A CI atual passou para schema v29 no Actions `47694056053`.

## Gate atual: EXP-00 — runtime

**Status: PARCIAL.** O código tem saída nativa CPAL, ring buffer SPSC limitado, conversão/resampling e comandos tipados de volume/mute. No estado atual, `npm run check` passou com Angular 229/229, arquitetura 9/9 e Rust workspace (141 ativos; três integrações live opcionais ignoradas); `npm run build` passou Angular production e Tauri Release. A sessão live de áudio/OCR/emulação e confirmação auditiva anterior permanecem evidência separada. Faltam QA interativo de dispositivo/controles e benchmark pareado antes de encerrar a fase.

### Itens que faltam validar

- [x] Confirmação auditiva foi dada pelo usuário em teste anterior; a sessão live mais recente confirmou saída CPAL ativa em 48 kHz estéreo durante OCR/emulação.
- [ ] Confirmar no painel de Configurações o dispositivo, estado do stream, taxa/canais de saída, contadores de callbacks, underruns, descartes e ocupação da fila.
- [ ] Testar volume, mute, pause/resume, reset, load state, troca de ROM e encerramento.
- [ ] Confirmar que ausência ou desconexão do dispositivo não impede a emulação e que o diagnóstico mostra o erro real.
- [ ] Solicitar OCR real durante o jogo no desktop e verificar visualmente resposta da interface, vídeo, controles e áudio durante a inferência.
- [ ] Trocar/reabrir ROM ou resetar enquanto OCR está ativo; confirmar que resultados obsoletos não aparecem na nova sessão.
- [x] Sessão live de 15 minutos passou com emulação, áudio e requests OCR frio/morno/cancelado; fila ficou limitada e processo encerrou. Métricas: 52.338 frames, 1.954 drops, 227.872 underruns/43.142.016 callbacks (0,53%), fila final 2.136/16.384, pico combinado cargo/test/Python 819 MiB.
- [ ] Repetir a inspeção visual do desktop. O canal Computer Use falhou ao conectar ao pipe nativo e não forneceu evidência visual.
- [ ] Coletar baseline comparável e final, nas mesmas condições, de FPS, frame time, CPU/RSS e OCR cold/warm. Há medições concorrentes anteriores, mas não um par antes/depois.
- [x] Rodar validação remota do GitHub Actions: Windows validation `47694056053` no SHA `0e6469b9923f376e65293174db2d3531ca483790` passou, incluindo build desktop, fixtures nativos e smoke de instalação/startup com schema v29. Isso não substitui QA local/físico, instalação limpa/upgrade ou benchmark pareado.

A confirmação auditiva foi fornecida pelo usuário em teste anterior. O teste live atual confirma a saída nativa CPAL ativa durante OCR e emulação; controles visuais do aplicativo e desconexão de dispositivo ainda aguardam QA manual.

## Status histórico registrado antes da retomada atual

O pacote completo, os critérios detalhados e as matrizes estão em [README.md](README.md), [MATRIZ-RASTREABILIDADE.md](MATRIZ-RASTREABILIDADE.md) e `prompts/`. EXP-01 e fases posteriores dependem da aprovação do gate EXP-00; não comece trabalho dependente antes de resolver o gate e avisar o usuário.

| Fase | Área principal | Status |
|---|---|---|
| EXP-01 | Experiência de emulação: rewind, velocidade, save/resume, gamepad e vídeo | Não iniciada; gate EXP-00 |
| EXP-01A | Gravação e cheats | Não iniciada; gate EXP-00 |
| EXP-02 | Detecção de diálogo | Não iniciada; gate EXP-00 |
| EXP-03 | OCR Lab, providers, qualidade e perfis de texto | Não iniciada; gate EXP-00 |
| EXP-04 | Perfis avançados de jogos | Parcial; aplicação manual de perfis OCR no OCR Lab implementada, memória/tiles e fixture runner pendentes |
| EXP-05 | Memória de tradução e glossários | Parcial por QA visual; variantes e rollback append-only, sugestões aproximadas manuais e filtro de exercícios já implementados. Provider remoto não aprovado. |
| EXP-06 | Contexto e conhecimento por jogo | Parcial: contexto local limitado por jogo/sessão/cursor (com opção explícita de histórico completo até o cursor), revisões reversíveis, perfis de fala, atribuição manual com histórico, merge/split de entidades e marcação/resolução de conflitos (schema v30). Isolamento por aprendiz, branch de save state e QA visual pendentes. Ver KB-EXP-06. |
| EXP-07 | Assistência progressiva | Parcial: níveis 0–4, modos Manual/Assistido/Imersão/Estudo/JLPT, furigana por token/sentença, pausa com cancelamento e retomada em memória no mesmo contexto; modo/alvo/nível no escopo dispositivo/perfil/perfil+jogo. JLPT filtra somente rótulos existentes; nenhuma classificação é inferida. Full check (235 TS, Angular 233/233, Rust 141) e build Tauri passaram em 2026-12-12. Pausa não restaura após reload; QA manual e dados JLPT com proveniência seguem pendentes. Ver KB-EXP-07. |
| EXP-08 | Mecanismo de conhecimento e progresso | Parcial: schema v27 com configurações/política por perfil e timezone; import/export JSON v1 validado, transacional e idempotente; Analytics em dias locais com DST; projeção reversível e perfis isolados. Reviews SRS/tentativas já registram evidências; revelações de leitura por token já entram no perfil com opt-in separado; revelações sem item linguístico confiável e QA manual permanecem pendentes. Ver KB-EXP-08. |
| EXP-09 | Gramática avançada | Parcial: regras versionadas/morfológicas, comparações curadas, caderno local com export/import JSON validado e link para perfis de fala da ROM ativa; faltam cobertura linguística ampla, corpus revisado e QA manual. Ver KB-EXP-09. |
| EXP-10 | Overlay de tradução | Parcial: legenda DOM bilíngue opt-in, tooltip/furigana por token, reposicionamento e captura PNG composta sob opt-in; identidade de frame/sessão está ligada ao OCR. QA WebView2/desktop, DPI/tela cheia e benchmark pareado continuam pendentes. Ver KB-EXP-10. |
| EXP-11 | Áudio japonês e listening | Parcial: TTS local, listening, shadowing consentido e ducking; QA com voz/dispositivo real e export/cache pendentes. Ver KB-EXP-11. |
| EXP-12 | Exercícios interativos e flashcards | Parcial; detalhes e pendências atualizados acima |
| EXP-12A | Escrita manual de kanji | Parcial: desenho/guia/feedback aproximado, export local SVG/PNG, tentativas locais explícitas por perfil com exclusão sincronizada de evidência EXP-08 `writing`, e criação explícita de flashcard editável. Calibração/revisão humana e QA físico/visual pendentes. |
| EXP-13 | Timeline de aventura | Parcial: agrega início/fim de sessão, diálogos, vocabulário, revisões, notas/bookmarks por perfil e metadados de captura/save/retrocesso; paginação estável e export. Schema v26 e eventos vinculados à sessão têm testes focados. Imagens e bytes de save não são copiados; branches, snapshots navegáveis, retorno seguro e QA manual continuam pendentes. Ver KB-EXP-13. |
| EXP-14 | Dificuldade e recomendações | Parcial: ranking explicável pelo corpus local corrigido; snapshots, senses/JLPT e QA pendentes. Ver KB-EXP-14. |
| EXP-15 | Kotoba Companion | Parcial: consulta local determinística; modelo conversacional, streaming e histórico persistido pendentes. Ver KB-EXP-15. |
| EXP-16 | Ferramentas de desenvolvimento | Parcial: status/runtime/audio/OCR e export redigido; memória/tiles/IPC/profilers indisponíveis no adapter atual. Ver KB-EXP-16. |
| EXP-17 | Gerenciador de componentes | Parcial: estado real de componentes e recursos locais; instalar/atualizar/remover sem catálogo verificado pendentes. Ver KB-EXP-17. |
| EXP-18 | Sistema de extensões | Parcial: providers internos/declarativos; plugins externos bloqueados sem sandbox. Ver KB-EXP-18. |
| EXP-19 | Analytics e estatísticas | Parcial: `/analytics`, metas e eventos agregados por dias locais no fuso do perfil com DST; export CSV/JSON/Markdown. Tempo ativo/compreensão não são inferidos; QA visual de relatórios/export pendente. Ver KB-EXP-19. |
| EXP-20 | Backup e portabilidade | Parcial: snapshot, preview read-only e restore do banco SQLite com migracao em staging e backup automatico pre-restore; arquivos externos, Portable Mode, retencao e Offline Mode global pendentes. Ver KB-EXP-20. |
| EXP-20A | Second screen e companion mobile | Parcial: janela Tauri somente leitura com estado OCR/geometria monitor-aware; PWA browser-only revisa cartões/vocabulário e recebe, em pacote separado, somente texto dos diálogos selecionados pelo usuário. Backup causal entre PWAs transfere cartões/vocabulário/eventos e exclui o histórico selecionado. Sem merge SRS no desktop, resolução assistida, pareamento/rede ou transferência do histórico bruto de captura; QA físico/móvel pendente. Ver KB-EXP-20A. |
| EXP-21 | Content Source API | Parcial: TXT/PNG, OCR e NLP locais; histórico de snapshots de texto explicitamente salvo por perfil (schema 19); tokens analisados podem iniciar cartão com verso manual e texto-fonte opt-in e usar TTS japonês local. Tradução/contexto integrados e ciclo de vida da imagem original pendentes. Ver KB-EXP-21. |
| EXP-21A | Fontes de leitura | Parcial: TXT/PNG/PDF/CBZ e texto EPUB local. PDF limitado a 50 páginas/64 MiB/16 MP/8192 px/8 MiB por página; CBZ ZIP limitado a 500 entradas, 50 PNG/JPEG e 64 MiB de páginas, sem extração em disco e com verificação de paths. EPUB preserva ordem do spine/ruby textual, recusa conteúdo remoto/paths inseguros e limita ZIP a 64 MiB/2.000 entradas, capítulos a 2 MiB/50 itens/32 MiB e texto a 200.000 caracteres. PDF.js/fflate e dados necessários estão empacotados localmente; navegação, OCR/regiões e posição por perfil funcionam. Cartão de token com verso manual/frase opt-in e TTS japonês local disponíveis; tradução/contexto antisspoiler e QA desktop pendentes. Ver KB-EXP-21A. |
| EXP-21B | Adaptador SNES | Bloqueada: Snes9x exige autorização para uso comercial e bsnes demanda revisão GPLv3; nenhum ABI/build/teste homebrew foi validado. Sem suporte anunciado; ver KB-EXP-21B. |
| EXP-21C | Adaptador Nintendo DS | Bloqueada: melonDS GPLv3; firmware, ABI, duas telas e touch sem validação. Sem suporte anunciado; ver KB-EXP-21C. |
| EXP-22 | Garantia de qualidade | Parcial: GitHub Actions `47318048867` no SHA `a0dc683` passou, incluindo Rust desktop Release, build do pacote e smoke de instalação/startup/schema v25 em caminho isolado no runner. QA local/hardware, acessibilidade, upgrade, benchmark pareado e outros gates continuam pendentes; ver KB-EXP-22. |
| EXP-23 | Release 2.0 | Bloqueada: CI e smoke NSIS isolado do runner passaram no SHA `a0dc683`; QA manual, upgrade/instalação limpa local, assinatura e revisão legal pendentes; ver KB-EXP-23. |

Para cada fase, audite primeiro o código existente. A matriz tem grupos de capacidades e precisa ser atualizada com evidência por requisito; não implemente uma capacidade apenas porque aparece no prompt.

## Retomada contínua — EXP-00/EXP-01 — 2026-12-02

Esta seção substitui os estados antigos acima para o trabalho atual; as listas anteriores permanecem como histórico.

- O usuário confirmou que ouviu o áudio produzido nos testes. `scripts/measure-live-ocr.ps1` completou uma sessão de 15 minutos: 52.614 quadros (58,46 FPS), 171.003.514 amostras não silenciosas, 43.693.056 quadros consumidos pelos callbacks, 24.711 descartes, 1.140.469 underruns, fila final 2.588/16.384. Pico agregado amostrado cargo/teste/Python: 822,3 MiB; CPU acumulada agregada: 71,61 s. A execução incluiu Manga OCR frio (9,399 s), morno (524 ms) e cancelamento real. Esses resultados não substituem inspeção visual do desktop nem o teste manual de todos os controles.
- `cargo test --workspace --locked`: PASS, 56 testes; 3 integrações opcionais ignoradas.
- `cargo clippy --workspace --all-targets --locked -- -D warnings`: PASS.
- `cargo fmt --all -- --check`: PASS após formatação.
- `npm test -- --watch=false`: PASS, 24 testes; `npm run lint`, `npm run format:check`, `npm run check:architecture` (39 arquivos) e `npm run test:architecture` (9/9): PASS.
- Testes Python: PASS, 3/3.
- `npm run build`: PASS, bundle Angular e Tauri Release locked.
- EXP-00 continua PARCIAL por controles/estado do dispositivo/desconexão, resposta visual durante OCR, inspeção visual e baseline pareado. A confirmação auditiva e a sessão de 15 minutos foram resolvidas.
- EXP-01 está EM ANDAMENTO: velocidade 0,5×/1×/2×/4× com mute fora de 1×; avanço exato de um quadro pausado; atalhos Ctrl+Shift+P/S/L; perfis de gamepad por ROM/dispositivo/deadzone; filtros visuais que não alteram canvas bruto; galeria local IndexedDB por ROM e exportação PNG; gravação atômica com rotação de backups. Ainda faltam calibração avançada de eixos e QA manual no desktop/gamepad físico.
- O usuário pediu que o QA manual fique para depois da implementação; portanto, avancei no trabalho independente sem declarar o gate EXP-00 aprovado. Não iniciar gravação/cheats (EXP-01A) antes de EXP-01 estar tecnicamente concluída.

## Evidência técnica já disponível para EXP-00

- OCR Manga OCR real cold/warm executado durante avanço do core, com input responsivo e sem bloqueio do loop; existe uma execução sob carga que ultrapassou 90 segundos e deve permanecer registrada.
- A geração de PCM não silencioso pelo mGBA foi comprovada por fixture homebrew e CTest anterior.
- O comando Angular `npm test -- --watch=false` passou 21/21 antes da troca do transporte Web Audio por CPAL; deve ser reexecutado agora.
- `cargo check --workspace --locked` passou após a criação do crate `audio-engine`; testes, Clippy, build Tauri e teste live devem ser repetidos depois das últimas alterações.
- A saída CPAL e seus callbacks ainda não foram confirmados auditivamente no desktop.
- O relatório técnico está em [KB-EXP-00-runtime-stabilization.md](../../development/reports/KB-EXP-00-runtime-stabilization.md); atualize-o com os resultados desta versão antes de encerrar a fase.

## Atualização ao interromper o trabalho

O usuário pediu para parar novos ajustes e publicar o estado atual, deixando a continuação para depois. Resultado do que já foi executado nesta sessão:

- `cargo check --workspace --locked`: PASS.
- `cargo test --workspace --locked`: PASS; 44 testes passaram e 3 integrações opcionais foram ignoradas.
- `cargo test -p audio-engine --locked`: PASS; 3/3.
- `cargo fmt --all -- --check`: PASS.
- `npm test -- --watch=false`: PASS; 21/21.
- `npm run lint`: PASS.
- `npm run check:architecture`: PASS; 33 arquivos TypeScript.
- `npm run test:architecture`: PASS; 9/9.
- `cargo clippy --workspace --all-targets --locked -- -D warnings`: FAIL; aponta `chunks_exact` com tamanho constante em `crates/audio-engine/src/lib.rs`. Correção deixada para a retomada, conforme pedido de parar ajustes.
- `npm run format:check`: FAIL; aponta apenas `apps/desktop/src/app/features/settings/settings.page.html`. Correção de formatação deixada para a retomada.
- `npm run build`: bundle Angular de produção foi gerado com sucesso; build Tauri Release foi interrompido a pedido antes de concluir. Não declarar build desktop aprovado.
- O teste live Manga OCR/emulação ainda não foi repetido após substituir Web Audio/IPC pela saída CPAL. As métricas live anteriores descrevem a implementação anterior e não servem como evidência do callback CPAL.
- Execução manual/auditiva no dispositivo, desconexão/reconexão do dispositivo, interação visual durante OCR e sessão prolongada continuam pendentes.

O código CPAL e os testes unitários já executados foram incluídos no estado a publicar, mas EXP-00 permanece **PARCIAL** até os itens acima serem retomados e o gate manual ser confirmado. Nenhuma fase posterior foi iniciada.

## Retomada e revalidação — 2026-12-02

Esta seção substitui os resultados de validação listados na atualização de interrupção acima; aquela seção permanece como histórico do estado publicado antes da retomada.

- `cargo clippy --workspace --all-targets --locked -- -D warnings`: PASS após trocar `chunks_exact` por `as_chunks` em `crates/audio-engine/src/lib.rs`.
- `cargo fmt --all -- --check`: PASS.
- `npm run format:check`: PASS após formatar `settings.page.html`.
- `npm run lint`, `npm run check:architecture` (33 arquivos), `npm run test:architecture` (9/9): PASS.
- `npm test -- --watch=false`: PASS, 21/21.
- `cargo test --workspace --locked`: PASS, 45 testes; 3 integrações opcionais ignoradas. O novo teste de runtime confirma PCM não silencioso da fixture homebrew.
- Testes Python do worker: PASS, 3/3.
- `scripts/build-mgba.ps1 -Configuration Release`: PASS; CTest 1/1, incluindo a fixture de áudio sustentado.
- `npm run build`: PASS; bundle Angular e Tauri Release locked.
- `scripts/measure-live-ocr.ps1`: PASS com CPAL atual. OCR frio 6,162 s, morno 281 ms; 363 frames/6,16 s (58,90 FPS); 583.312 frames PCM produzidos; 296.736 frames consumidos pelo callback; 1.166.576 amostras não silenciosas; zero descartes; 5.119 frames de underrun; fila 2.128/16.384; pico amostrado de working set agregado cargo/teste/Python 823,2 MiB. O teste também confirmou 16 frames avançados durante a inferência morna e cancelamento real do terceiro pedido.
- Causa encontrada na primeira tentativa live: a fixture usava envelope decrescente (`NR12=0xF3`) e ficava silenciosa durante OCR frio. `tools/fixtures/create_homebrew.py` agora usa volume sustentado (`NR12=0xF0`); a fixture regenerada tem SHA-256 `2f01bd008d10af3c6336fe0d5861d85afb3606456a79beb68d5b8a2bbcee3d5e`.
- Causa encontrada na segunda tentativa live: a geração de cancelamento era lida depois da gravação da captura, permitindo que cancelamento durante essa preparação fosse perdido. `OcrRuntime` agora captura a geração no início de `recognize_png_reserved`; a tentativa live seguinte passou.

**EXP-00 permanece PARCIAL e bloqueia fases dependentes.** O callback CPAL foi observado consumindo frames durante OCR, mas isso não prova som audível. Ainda faltam confirmação humana de áudio no desktop, validação visual da janela durante OCR, volume/mute/pause/resume/reset/load state/troca de ROM, ausência/desconexão de dispositivo, sessão de 15 minutos e inspeção visual. A ferramenta Computer Use falhou duas vezes ao conectar ao pipe nativo. As métricas atuais e históricas não formam um par baseline/final medido sob as mesmas condições. CI remoto também não foi executado.

- Adendo EXP-01: rewind opt-in captura snapshots a cada 60 frames, com política padrão de 30 segundos/64 MiB, validação de limites, ramificação ao voltar, pausa, flush de áudio e invalidação da sessão OCR. O teste com mGBA real `rewind_restores_an_older_snapshot_and_branches_while_paused` passou. Permanecem quick resume, slots e os itens manuais acima.
- Adendo EXP-01: também foram adicionados cinco slots por hash da ROM, miniaturas PNG locais, confirmação antes de sobrescrever/carregar, metadados com schema versionado e validação do caminho. Estados KBST2 carregam hash SHA-256 da ROM e tag fixada `mgba-0.10.5`; quick resume é opt-in, pergunta antes de carregar e ignora estado inválido/incompatível. O loader manual continua aceitando KBST1 legado. Export/import ainda não implementados.
- Adendo EXP-01: a captura de botão do gamepad agora usa a borda de pressão do dispositivo conectado; conflito de binding troca a ação ocupante e Escape cancela a captura. A calibração avançada de eixos e os fluxos de desconexão ainda precisam de implementação/QA.
- Adendo EXP-01: estados podem ser exportados/importados pelo diálogo do sistema no formato `.kbst` versionado, validando ROM/schema/core e limite de tamanho; importar pede confirmação e o usuário pode salvar depois em um slot. A galeria agora ordena por mais recente/mais antiga e permite excluir captura com confirmação.


## Revalidacao EXP-01 - captura de eixo e fechamento automatizado - 2026-12-02

- Captura de eixo implementada no perfil local por jogo/dispositivo, junto de captura de botao, deadzone e troca de conflitos. A captura requer movimento novo e Escape cancela.
- Import/export `.kbst`, ordenacao/export/exclusao confirmada na galeria foram incluidos e validados.
- `npm run check`: PASS (arquitetura 40 TS/9 testes, Angular 25/25, Rust 57 PASS e 3 opcionais ignorados, format, lint, rustfmt, Clippy). Worker Python: 3/3. `npm run build`: PASS Angular production e Tauri release.
- QA manual continua para dispositivo de gamepad, filtros/galeria/slots, controles durante OCR e ciclo de vida/troca de ROM. O gate EXP-00 permanece PARCIAL. EXP-01 tambem nao implementa renomear slots. Nenhum CI remoto foi executado.

### EXP-05 — intercâmbio CSV validado (2026-12-03)

Import/export CSV adicionado ao glossário existente, com prévia e importação transacional, limite de 1 MiB/1.000 termos, deduplicação por escopo/termo e neutralização de fórmulas para planilhas. Testes cobrem round-trip japonês/aspas/quebras de linha, formatos inválidos e limites. `npm run check` passou (arquitetura 173/9, Angular 153/153 e workspace Rust; 3 integrações live opcionais ignoradas); `npm run build` passou Angular production/Tauri Release. EXP-05 continua parcial: variantes literal/explicativa, revisão/rollback humano, busca aproximada sugestiva e integração da exclusão às métricas/revisões pendentes. Provider remoto não existe; comparação, rate limit, circuit breaker e estimativa de custo remotos ficam inaplicáveis enquanto não houver provider externo aprovado. QA visual/manual pendente.

### EXP-07 em execução — 2026-12-03

A preferência de ajuda 0–4 foi ligada ao painel: conteúdo de níveis superiores não é renderizado antes do nível selecionado; teste Angular verifica texto original sem furigana/detalhes/tradução no nível 0. A fase está parcial; aguardam eventos de revelação, política por perfil/jogo, controles de fonte, seleção por frase, mais validações e QA visual no final.

### Revalidação EXP-06 — 2026-12-03

Schema v21 adiciona revisões append-only de afirmações e arquivamento recuperável. A UI permite revisar origem/texto, arquivar com confirmação, abrir revisões, restaurar e navegar ao diálogo fonte; fatos arquivados não entram no retrieval. `cargo test -p kotobaboy-storage --locked` passou 43/43. `npm run check` passou (178 TS, arquitetura 9/9, Angular 160/160, Rust 116 passaram/3 integrações live opcionais ignoradas); `npm run build` passou Angular production/Tauri Release locked, com aviso SCSS 11,16 KiB/8 KiB. Perfis de falante, isolamento por perfil, merge/split, conflitos, branch de save state e QA visual permanecem parciais. Relatório: `KB-EXP-06-context-engine.md`.

### EXP-06 perfis de fala — 2026-12-03

Schema v23 armazena campos linguísticos observados por personagem/jogo e atribuições manuais por diálogo, com restrição contra vínculos entre jogos. Storage passou 45/45; Clippy do storage e `cargo check -p kotobaboy-desktop --locked` passaram. `npm run check` passou com arquitetura 178 TS/9 regras, Angular 160/160 e workspace Rust (3 integrações live opcionais ignoradas); `npm run build` passou Angular production/Tauri Release locked. O smoke NSIS foi atualizado para exigir as novas tabelas, mas ainda não foi executado no runner. Perfil por aprendiz, histórico de atribuição, merge/split, branch e QA manual seguem pendentes.

### Revalidação EXP-07 — 2026-12-03

Furigana seletiva pode ser ocultada/revelada por token; desafio de escuta remove resposta do DOM enquanto oculta; escala da fonte japonesa persiste. Histórico local de revelações é opt-in, guarda somente metadados, deduplica por captura/tipo/alvo/nível, limita 1.000 eventos e permite exclusão. `npm run check` passou (178 TS, arquitetura 9/9, Angular 160/160, Rust 115 passaram/3 testes live opcionais ignorados); `npm run build` passou Angular production e Tauri Release locked, com aviso SCSS 11,16 KiB/8 KiB. Perfil/jogo, seleção por frase, pausa/restauração, adaptação de conhecimento e QA visual/manual seguem pendentes. Relatório: `KB-EXP-07-progressive-assistance.md`.

### EXP-08 em execução — 2026-12-03

SQLite v8 e tela de Mapa de conhecimento implementados com múltiplos perfis, sentidos distintos e projeções qualitativas. Eventos idempotentes explicitam respostas e autoavaliação; exposição não aumenta domínio. Falta histórico de revisão/rollback de evidência, integração automática com SRS e eventos de revelação, export e validação completa desta fase.


## Revalidação EXP-09 — 2026-12-03

A cobertura do Grammar Lab foi ampliada com candidatos morfológicos para ば/たら/なら/と, volitiva, causativa, contração de ている, intenção つもり e expectativa べき, além de comparações curadas apresentadas na UI. Testes NLP 12/12, lint/arquitetura/Angular e workspace Rust passaram (npm run check; 89 testes Rust, 3 integrações opcionais ignoradas). Consulte KB-EXP-09-advanced-grammar.md; a fase continua PARCIAL até cobertura/corpus e revisão humana.

#### Link do Grammar Lab para perfil de fala — 2026-12-03

O link abre `/story-context` com a ROM ativa como parâmetro, permitindo consultar perfis de fala específicos do jogo sem atribuir automaticamente o texto estudado. `npm run check` passou (178 TS, arquitetura 9/9, Angular 160/160 e Rust workspace; três integrações live opcionais ignoradas); `npm run build` passou Angular production/Tauri Release locked. Continua faltando validar visualmente o percurso e ampliar cobertura/corpus linguístico independente.


## Revalidação EXP-10 — 2026-12-03

A legenda agora tem contraste alto e restauração de todas as preferências por ROM. Normalização e testes verificam dados inválidos, limites e isolamento. npm run check passou (Angular 63/63, arquitetura 129 arquivos/9 regras e Rust workspace 89, com três integrações opcionais ignoradas); npm run build passou Angular/Tauri Release. Tooltip, furigana na camada, arraste, captura opt-in e QA visual permanecem pendentes. Ver KB-EXP-10-translation-overlay.md.


### Revalidação EXP-21A e EXP-22 — tradução local opt-in (2026-12-03)

O leitor agora permite traduzir localmente a frase do token após consentimento explícito, sem enviar contexto de jogo/glossário/história e sem salvar a tradução. Descoberta do Ollama e inferência/SQLite executam em worker bloqueante; cancelamento e descarte de resultados obsoletos estão cobertos por testes. `npm run check`, `npm run build` e `npm run package` passaram; preview unsigned de 29,49 MiB, SHA-256 `4C4D56C5C86605EC234DF1BE5F8ED6F9DD9DEAAAF583EE706B0C3722FBC41538`, não instalado/publicado. EXP-21A e EXP-22 continuam PARCIAIS até QA manual de Ollama/WebView/acessibilidade e demais gates de qualidade. Ver `KB-EXP-21A-reading-sources.md` e `KB-EXP-22-quality-assurance.md`.


### Revalidação EXP-20A — companion PWA offline (2026-12-03)

Implementado `/companion-mobile` com pacote manual limitado, revisão local de quatro notas, IDs/parentEventId para o histórico que fica apenas nesta origem, dedupe de conteúdo e recusa de conflito. PWA tem service worker com shell local/lazy chunks e nenhuma cache de dados; as rotas Tauri são bloqueadas no browser. Saída estática precisa ser hospedada em HTTPS com fallback SPA; nenhum servidor LAN ou serviço de sync foi criado. `npm run check` (Angular 128/128, arquitetura 163/9, workspace Rust) e `npm run package` passaram. NSIS local `NotSigned`, 29,47 MiB, SHA-256 `93F8A9D20E3368F5426E59977A52F80F262F158202FCE1264B127DEB9A4073E2`, não instalado/publicado. Android/iOS, modo avião, acessibilidade, host e merge causal desktop continuam pendentes; EXP-20A segue PARCIAL.

### Follow-up — backup causal manual mobile-to-mobile — 2026-12-03

O companion exporta cartões, vocabulário e eventos causais em pacote JSON v1 e importa o mesmo formato em outra PWA; o desktop exporta termos filtrados sem IDs de jogo/SHA de ROM, com frase opcional. Importações lineares reaplicam a agenda em ordem de parentEventId; repetição é idempotente. IDs conflitantes e ramificações concorrentes são recusados antes da gravação. Texto de origem continua opt-in; datas são Unix UTC em segundos, sem compensação automática para relógio incorreto. Testes mobile 12/12, exportador de vocabulário 3/3, guard 2/2. `npm run check` passou (166 TypeScript, Angular 137/137, arquitetura 9/9 e Rust workspace; três testes live opcionais ignorados); `npm run package` passou. Preview local NotSigned: 29,55 MiB, SHA-256 `97D76C78E81510FCBDCEBB36E4DCD71CFE18CD862D3945EA7561BE93B3588DFD`, não instalado/publicado. O merge para desktop, resolução assistida de ramos, host HTTPS e QA Android/iOS/modo avião/acessibilidade continuam pendentes; EXP-20A permanece PARCIAL.

### Revalidação EXP-22/23 após histórico móvel seletivo — 2026-12-03

`npm run check` passou com arquitetura 169 TypeScript/9 regras, Angular 141/141, lint/formatação e workspace Rust; três integrações live OCR/Ollama foram ignoradas. `npm run package` passou e produziu preview NSIS unsigned de 29,47 MiB/30.904.378 bytes, SHA-256 `CC7C9A47E6FEF620096B70E599B78C76BF5F1FD7155FA0123A100DA27F72679E`, não instalado/publicado. O `ngsw.json` contém shell de 6 arquivos, 31 chunks lazy e 0 grupos de dados; isso não substitui teste offline em dispositivo. QA desktop/WebView/áudio/acessibilidade, host e dispositivos móveis, instalação limpa/upgrade, benchmark pareado e CI remoto verde continuam pendentes. EXP-22 permanece PARCIAL e EXP-23 BLOQUEADA.

### EXP-01 — calibração de eixos — 2026-12-03

Calibração por ROM e dispositivo concluída localmente: até 120 amostras neutras, mediana do centro, seis segundos para percorrer os extremos, aceitação somente de faixas válidas e normalização assimétrica antes da zona morta. Eixos/botões ficam suprimidos durante a coleta; cancelar, perder foco, desconectar/trocar controle ou trocar ROM encerra a captura. `npm run check` passou (172 TS, arquitetura 9/9, Angular 146/146 e workspace Rust; 3 integrações live opcionais ignoradas). `npm run package` passou: preview NSIS unsigned 29,46 MiB/30.893.573 bytes, SHA-256 `A706B45A75BC7F562E778870D97BFA6BD147A5FA6DB62D4F60C9E49CA38B930D`, `NotSigned`, não instalado/publicado. Aviso SCSS do emulador: 11,16 KiB/8 KiB. Gamepad físico e QA visual/manual continuam pendentes; EXP-01 e gate EXP-00 seguem parciais.

### EXP-01A — auditoria do caminho A/V — 2026-12-03

Confirmação por inspeção: `MediaRecorder` recebe somente `canvas.captureStream`; `audioCapture` permanece `false`; Tauri recebe somente chunks WebM codificados. O PCM do mGBA é consumido pelo worker de runtime e entregue ao CPAL (`AudioEngine::push_i16`), sem tap, fila de gravação ou timestamps compartilhados. Não encaminhar PCM para captura no callback CPAL nem capturar microfone/desktop. Desbloqueio exige projeto de tap PCM limitado no worker, sincronização por timestamp/sessão e encoder/muxer permitido com teste marcador. Sem fixture comprovando efeito de cheat e sem QA WebView/playback, EXP-01A continua PARCIAL. Detalhes em `KB-EXP-01A-recording-cheats.md`.

### EXP-02 — observabilidade da heurística — 2026-12-03

Instrumentação volátil por sessão adicionada para candidatos, rejeições do usuário, amostras adiadas durante OCR e latência desde o começo da estabilidade. O teste sintético valida 500 ms a 4 Hz e reset ao trocar sessão; não constitui corpus nem mede precisão/recall ou perda de diálogos. `npm run check` passou (172 TS, arquitetura 9/9, Angular 147/147, Clippy/Rust 114 ativos; 3 integrações live ignoradas). `npm run build` passou Angular production e Tauri Release locked. EXP-02 permanece PARCIAL por corpus independente, máscaras/calibração e QA visual.

### EXP-03 — CER manual no OCR Lab — 2026-12-03

Referência digitada por região, CER por code point sem normalização Unicode e export JSON local opt-in de até 2 MiB sem imagem/nome de arquivo. Testes incluem dakuten, pontuação e limites. `npm run check` passou (172 TS, arquitetura 9/9, Angular 149/149, Rust 114 ativos; 3 integrações live ignoradas); `npm run build` passou Angular production e Tauri Release locked. Não há dataset train/holdout autorizado nem comparação de providers; nenhum resultado de qualidade geral é alegado. EXP-03 parcial.

### EXP-04 — aplicação explícita de perfis OCR no OCR Lab — 2026-12-03

O OCR Lab lista perfis locais pelo SHA da ROM ativa e permite escolher/aplicar suas regiões após importar uma imagem. A compatibilidade exige hash exato, plataforma suportada e proporção compatível com o quadro nativo; as coordenadas são escaladas para os pixels da imagem. Nome e pré-processamento de cada região acompanham preview, inferência e export. Testes cobrem escala, preservação desses metadados e rejeição de hash/plataforma/proporção divergentes. `npm run check` e `npm run build` desta retomada estão registrados no relatório da fase. EXP-04 segue parcial: leitura segura de memória/tiles/hooks continua indisponível no runtime, e fixture runner, perfil autorizado de memória/tiles, catálogo comunitário e QA instalado/visual não foram implementados ou verificados.

### Atualização EXP-05 e CI desktop Release — 2026-12-03

EXP-05: SQLite v20, variantes/revisão humana recuperável, precedência por chave exata e sugestões aproximadas não aplicadas foram implementadas. `npm run check` passou (arquitetura 175/9, Angular 156/156, Rust 115 ativos; três integrações live opcionais ignoradas) e `npm run build` passou (Angular production e Tauri Release locked). O aviso de SCSS do emulador está em 11,16 KiB/8 KiB. QA visual/manual segue reservado ao usuário.

CI: os logs enviados pelo usuário apontam que o build Cargo standalone requer o diretório configurado como recurso Tauri mesmo antes de `npm run package`. O workflow cria `target/third-party-resources` vazio antes da etapa Rust; o packaging continua gerando e incluindo os avisos/licenças depois. Build local Release passou com esse diretório. A correção ainda requer uma execução remota do GitHub Actions; não foi feito push nem tentativa de CI remoto.

### Follow-up EXP-10 — tokens bilíngues

Tooltip de token acessível por mouse e foco e furigana opcional para tokens com leitura agora aparecem na legenda bilíngue. A associação usa os spans UTF-16 do resultado NLP e só enriquece quando a fatia ainda corresponde exatamente ao texto OCR atual. A preferência é local por ROM. Arraste, identificação exata de frame, export de screenshot composto e QA visual permanecem pendentes.

Validação: `npm run check` PASS (180 arquivos TS, arquitetura 9/9, Angular 162/162 e validações/testes Rust; dois testes live Ollama ignorados). `npm run build` PASS, inclusive Cargo Release locked com `target/third-party-resources` presente; aviso Angular SCSS 11,63/8 KiB. CI remoto e QA desktop continuam pendentes.


### Auditoria EXP-11 — áudio japonês

A auditoria confirmou os fluxos já implementados de TTS local, shadowing consentido e ducking reversível. A API Web Speech não entrega waveform; export/cache depende de seleção e revisão de motor que forneça samples, licença e empacotamento, então nenhum provider novo foi adicionado nesta retomada. `npm run check` (180 TS, Angular 162/162, arquitetura 9/9, Rust) e `npm run build` (Angular/Tauri Release locked) passaram. QA auditivo/físico de voz, microfone e ducking permanece para a rodada final; EXP-11 continua PARCIAL.


### Auditoria EXP-12 — exercícios e revisão

Reconfirmados os exercícios existentes de fonte confirmada, tentativas imutáveis e projeção EXP-08, além de cartões SRS e intercâmbio de cartões sem histórico/mídia. Permanecem sem implementação rubrica semântica revisável para interpretação/compreensão contextual, política de estudo local com DST, reprocessamento/export de tentativas e export de mídia. Não avaliar paráfrases automaticamente sem rubrica validada. `npm run check` (180 TS, Angular 162/162, arquitetura 9/9 e Rust) e `npm run build` (Angular/Tauri Release) passaram. QA visual/teclado/Anki fica para rodada final. EXP-12 segue PARCIAL.


### EXP-12A — integração de prática de escrita

A tentativa salva agora projeta evento `writing/exposure` no EXP-08 sem `correct` ou conversão de feedback geométrico em nota; apagar a tentativa remove também sua evidência. A página de caligrafia cria cartão de kanji por ação explícita usando leituras/significados locais editáveis. Migration v23→v24 preserva `learning_events` e `study_attempts`; storage 46/46, `npm run check` (182 TS, Angular 164/164, arquitetura 9/9 e Rust) e `npm run build` passaram. SCSS do emulador em 11,63/8 KiB. Parser PowerShell passou; smoke NSIS e CI remoto não foram executados. A etapa permanece PARCIAL até calibração humana e QA desktop de escrita, export e cartão.

EXP-14 re-audit: local corpus analysis is limited to 100 dialogs/20,000 characters and prefers corrected text; profile coverage/ranking remains cautious. Full check/build passed after schema v24. Persisted reproducible snapshots, licensed sense/JLPT/gender data, whole-game inference and manual QA remain. See KB-EXP-14.

EXP-15 re-audit: bounded deterministic Companion lookup and explicit vocabulary actions remain offline. Full check/build passed after schema v24. No provider/consent/streaming, persistent exportable per-profile conversations, branch selection or manual QA; no LLM or network behavior was simulated. See KB-EXP-15.

EXP-16 re-audit: opt-in runtime/audio/OCR diagnostics are bounded and exports redact identifying data. Full check/build passed after schema v24. Memory inspection/rendering, hooks, frame/IPC/process profiling and CER remain unavailable until safe native APIs and licensed fixtures exist; physical/performance QA remains. See KB-EXP-16.

EXP-17 re-audit: read-only bounded inventory/resource scan remains valid; full check/build passed after schema v24. Trusted signed/versioned catalog, staging/rollback, cleanup policy and clean-profile install evidence are missing, so package installation and removal are not exposed. See KB-EXP-17.

EXP-18 re-audit: internal/declarative provider catalog is present and optional Ollama probing is explicit/loopback-only. Full check/build passed after schema v24. Third-party executable extensions remain blocked pending a verifiable Windows sandbox, mediated permissions, limits and revocation. See KB-EXP-18.

EXP-19 re-audit: recorded-event aggregates/goals remain deterministic; full check/build passed after schema v24. Active time, local timezone/DST and comprehension are not inferred; export and timezone QA remain. See KB-EXP-19.

EXP-20 re-audit: SQLite Online Backup, verified preview, staged migration and pre-restore rollback remain; check/build passed after schema v24. Backup excludes external game files and its SHA-256 is not authentication. Crash recovery, external files, Portable/Offline Mode, retention and manual restore QA remain. See KB-EXP-20.

EXP-20A re-audit: bounded manual card/vocabulary/history packages and causal mobile review backup remain implemented; check/build passed after schema v24. Existing package/hash evidence is historical, not regenerated. No authenticated pairing/network, desktop review merge or device/HTTPS/offline/accessibility QA. See KB-EXP-20A.

EXP-21A re-audit: reading sources and explicit local study integration pass full check/build after schema v24; physical WebView/OCR/audio/install QA remains. EXP-21B/21C remain blocked with no adapter or proprietary firmware/core added; legal, ABI and authorized fixture gates still apply.

EXP-22 Windows CI follow-up: resource source creation is ordered before standalone Cargo Release and local Tauri Release succeeds; CI remote remains unverified. Full check/build pass at schema v24. See KB-EXP-22; NSIS smoke and manual release gates remain.

EXP-23 gate re-audit: current schema v24 check/build pass and the missing-resource workflow step is present. CI remote, current installer smoke, clean install/upgrade, legal/signature/manual QA are not evidenced; release remains blocked and unpublished.

## Checkpoint de retomada — 2026-12-03

A EXP-12A foi integrada ao EXP-08 (schema v24), e EXP-13 a EXP-21A foram revalidadas; EXP-21B/21C continuam bloqueadas. O build local passou e o workflow prepara `target/third-party-resources` antes do Cargo Release standalone, mas não houve CI remoto após a correção. EXP-22 é PARCIAL e EXP-23 BLOQUEADA até Actions, smoke/instalação e QA manual. Commits, evidências e próximo prompt: `docs/development/reports/KB-RETOMADA-EXP-05-E-FASES-RESTANTES.md`.

EXP-13 session lifecycle implementation: SQLite v24→v25 now persists game-session start/end on ROM load/rotation/main-window close; dialogs/story context use the active session. Storage tests 48/48 and desktop tests 26/26 pass. Full `npm run check` and `npm run build` pass, including Tauri Release; the smoke NSIS script targets schema v25 and its PowerShell parser passes. Physical lifecycle QA remains; screenshots/save/rewind/branches/replay remain open.

EXP-22/23 latest validation after schema v25: `npm run check` and `npm run build` both pass locally, including Cargo/Tauri Release with `target/third-party-resources` present. The original resource-path error did not recur. No GitHub Actions run after the change, NSIS installation smoke, clean install/upgrade, legal/signature review or physical QA is evidenced; EXP-22 remains PARTIAL and EXP-23 BLOCKED.

Checkpoint de retomada 2026-12-04: árvore estava limpa e `main` tinha 25 commits locais à frente de `origin/main`; foi solicitada publicação desses commits. CI remoto e as pendências de QA/produto seguem abertos. Consulte `docs/development/reports/KB-RETOMADA-POS-PUSH-2026-12-04.md`. Nenhum build/validação foi executado nesta retomada.

## Continuação local — eventos de emulação na EXP-13 (2026-12-04)

A timeline passou a registrar metadados de capturas, slots de save state e retrocessos em memória, sempre associados à sessão/jogo corrente. A migration v25→v26 e a rejeição de sessão incompatível passaram nos testes focados; o adapter Tauri compila. Os dados não incluem PNG nem conteúdo de estado. O smoke NSIS exige schema v26, mas a execução remota registrada acima é anterior a esta alteração e validou v25.

Continuam pendentes novo CI sobre schema v26, QA manual, precisão subsegundo, branches, snapshots históricos navegáveis e restauração segura. EXP-13 permanece PARCIAL.


## Atualização mais recente — 2026-12-06

Este registro complementa o snapshot de 2026-12-04. EXP-08 ganhou exportação/importação de perfil em JSON versionado, limitada a 10.000 eventos/12 MiB, validada no Angular e Rust, transacional e idempotente. `npm run check` e `npm run build` passaram na árvore de trabalho. A fase permanece PARCIAL por política versionada/configurável, timezone/DST e integração automática de eventos. Ver `docs/development/reports/KB-EXP-08-knowledge-engine.md`. Outras fases permanecem conforme o status e as matrizes vigentes; este addendum não fecha o backlog global.
### Atualização corrente — EXP-08 e validação local (2026-12-06)

EXP-08 schema 27 agora grava timezone e política qualitativa configurável por perfil, preservando defaults em migration 26→27. Archives JSON v1 importam/exportam settings; Analytics agrega dias locais em janelas IANA com DST. `npm run check` passou em 209 TypeScript/9 regras, Angular 195/195, format/lint, rustfmt/Clippy e testes Rust; `npm run build` e `npm run package` passaram. O NSIS unsigned tem 29,59 MiB/31.031.015 bytes, SHA-256 `F263AD5C9FF3EE79D8AC355FDCC24CD678703C6E43D1DC6F6D677AAF22A959A1`. Live Ollama 2/2; CTest mGBA 1/1; sessão real OCR+emulação+CPAL passou 15 min (cold 59,824 s; warm 483 ms; 58,55 FPS no cold; 52.338 frames; 1.954 drops; 227.872 underruns/43.142.016 callbacks = 0,53%; CPAL 48 kHz estéreo; fila final 2.136/16.384; pico monitorado 819 MiB). GitHub Actions run 47674032260 passou no SHA `753d8a902c128da14bc34fe292c323489d3f4f09`, incluindo instalação/startup schema 27. EXP-08 permanece PARCIAL: leitura de furigana por token grava evidência no perfil ativo após segundo opt-in; outros eventos sem item permanecem locais e QA visual segue pendente.

EXP-12 também ganhou exportação local JSON de até 100 tentativas recentes por perfil. Snapshots de exercício/rubrica e identificadores de ROM/diálogo são omitidos por padrão; a inclusão exige opt-in. Cobertura unitária do utilitário: 3/3; validação completa ainda pendente. Rubrica semântica, reprocessamento, mídia, calendário SRS por fuso/DST e QA manual continuam abertos.

Validação concluída em 2026-12-06: `npm run check` passou com 211 arquivos TS, arquitetura 9/9, Angular 198/198, lint/formatação, rustfmt/Clippy e 134 testes Rust; 3 integrações live opcionais foram ignoradas. `npm run build` passou Angular production e Tauri Release. O aviso de SCSS do emulador permanece (11,63/8 KiB). Relatório: `docs/development/reports/KB-EXP-12-interactive-exercises.md`.

EXP-07 recebeu atalhos Alt+Seta esquerda/direita para percorrer tokens dentro do painel de estudo. Eventos em campos editáveis são ignorados; os atalhos são consumidos dentro do painel e não acionam os controles do emulador. Cobertura focada 2/2; lint e build completos pendentes. As políticas por perfil/jogo, pausa/restauração, seleção por sentença, adaptação e QA manual permanecem abertas.

Validação EXP-07 atalhos (2026-12-06): `npm run check` passou — arquitetura 213 TypeScript, Angular 200/200, Rust 134, 9/9 testes arquiteturais e lint/format/fmt/Clippy; 3 integrações opcionais ignoradas. `npm run build` passou incluindo Tauri Release. Warning SCSS existente 11,63/8 KiB. CI remoto para esta revisão será verificado após publicação.

Atualização EXP-07 escopos de preferência (2026-12-06): assistência salva por dispositivo, perfil ou perfil+jogo; troca de contexto restaura override e mantém preferência global antiga como fallback. Teste focado 3/3. `npm run check` PASS (218 TypeScript, Angular 208/208, arquitetura 9/9 e workspace Rust) e `npm run build` PASS (Angular/Tauri Release); aviso SCSS existente 11,98/8 KiB. Seleção por frase, pausa/restauração, modos JLPT/assistido, adaptação baseada em evidência e QA visual permanecem pendentes.

Atualização EXP-07 seleção por sentença (2026-12-06): botão no token selecionado mostra/oculta leituras de todos os tokens com furigana disponível na sentença delimitada por pontuação japonesa/portuguesa ou quebra de linha; registros consentidos continuam sem texto. Testes focados 5/5. Validação completa passou (220 TypeScript, Angular 211/211, arquitetura 9/9, Rust 134, lint/format/Clippy) e build Angular/Tauri Release passou, com aviso SCSS conhecido 11,98/8 KiB. Pausa/restauração, modos pedagógicos e adaptação por conhecimento continuam.

Atualização EXP-07 pausa de estudo (2026-12-06): controle explícito retira texto do DOM, cancela TTS e tradução em curso e interrompe gravação de microfone; retomar mantém contexto somente enquanto perfil, jogo e captura não mudaram. Mudança de contexto limpa seleção e revelações. Sem persistência de texto/captura nem retomada após reload. `npm run check` PASS (Angular 211/211, arquitetura 9/9, 134 Rust) e `npm run build` PASS (Angular/Tauri Release); warning SCSS 11,98/8 KiB. Adaptação por mapa de conhecimento, modos de assistência e QA manual continuam pendentes.

Atualização EXP-07 adaptação ao mapa (2026-12-06): opt-in consulta estimativas `reading` do perfil ativo, correspondendo exatamente lexema+leitura. `unknown/studying` recebem ajuda automática; estimativas reconhecidas/consolidadas exigem ação explícita para revelar e dados sem correspondência mantêm modo manual. Sem gravação automática de aprendizagem. Função utilitária 3/3; `npm run check` PASS (222 TypeScript, Angular 214/214, 9/9 arquitetura, 134 Rust) e build Angular/Tauri Release PASS; warning SCSS 11,98/8 KiB. Commits de escopo, sentença e pausa têm Actions Success. Commit `77208f5` está publicado e Actions `47682025633` está In progress; live Ollama 2/2 passou com qwen2.5:3b. Modos JLPT/assistido e QA visual/manual aguardam.

A Actions Windows `47677091971` passou no SHA `0eb25b3b4c27149e6f934eba423dfd77646a57e3`, incluindo release, pacote NSIS e smoke de instalação/startup com schema 27. A exportação de tentativas anterior também passou na Actions `47676205214`.

EXP-10 ganhou reposicionamento livre do overlay por arraste e setas, com limites de geometria, persistência por ROM e compatibilidade com preferências antigas acima/abaixo. Testes focados 8/8, arquitetura 215 TS e ESLint passaram. Build/check e QA visual/instalado ainda pendentes; frame ID nativo e export PNG composto continuam abertos.

Validação local concluída para o overlay: `npm run check` (215 TS, 9/9 regras, Angular 205/205, Rust 134, lint/format/rustfmt/Clippy) e `npm run build` passaram; 3 integrações live opcionais foram ignoradas. SCSS 11,98/8 KiB, abaixo do limite fatal de 12 KiB. A Actions do incremento ainda será verificada após publicação.

### EXP-10 — sequência nativa vinculada à captura (2026-12-06)

O adendo anterior descreve o estado da revisão precedente. O frontend agora lê a sequência do frame binário, descarta respostas de leitura que cruzem troca de ROM/sessão, e associa a sequência/sessão ao frame OCR e às capturas locais. A sequência é persistida em `dialogs.frame_sequence` com migration v27→v28, preservando valores nulos em dados legados. `npm run check` passou (225 TS, arquitetura 9/9, Angular 217/217 em 59 arquivos, Rustfmt/Clippy e 135 testes Rust ativos; três integrações live ignoradas). `npm run build` passou em Angular production e Tauri Release; o warning SCSS 11,98/8 KiB permanece. Composição opt-in do PNG, QA visual/instalado e medições pareadas permanecem abertos; EXP-10 continua PARCIAL. Detalhes: `docs/development/reports/KB-EXP-10-translation-overlay.md`.

Atualização EXP-10 — captura PNG (2026-12-06): a legenda visível agora pode ser composta somente na próxima captura após uma opção explícita, desmarcada por padrão; a composição mapeia a área letterboxed do canvas para a resolução nativa, rasteriza cópia DOM em canvas separado e omite o handle de arraste. Teste focado do adapter 3/3, `npm run check` (227 TS, Angular 220/220, 135 Rust ativos) e `npm run build` passaram. Actions Windows 47688272287 passou pacote NSIS e smoke de instalação/startup schema 28. QA visual no WebView2/desktop instalado e medições pareadas de FPS/latência continuam pendentes, portanto EXP-10 segue PARCIAL.

Atualização EXP-12 — agenda SRS local (2026-12-06): os intervalos de revisão agora usam dias civis no fuso IANA configurado no perfil e preservam o horário local nas transições DST; horários inexistentes/ambíguos têm resolução determinística. Algoritmo v2 fica registrado nas novas tentativas de revisão e a nota “de novo” mantém 10 minutos. Storage 60/60 e Clippy do crate passaram; full check/build ainda em validação. Permanecem abertas rubrica semântica revisável, reprocessamento, exportação de mídia e QA manual.

Validação final da agenda SRS (2026-12-06): `npm run check` passou (arquitetura 227 TypeScript, testes arquiteturais 9/9, Angular 220/220, Rust 134 ativos; três integrações live opcionais ignoradas) e `npm run build` passou (Angular production/Tauri Release locked). O calendário por fuso/DST foi fechado; seguem abertos somente os itens da linha EXP-12 acima que exigem política pedagógica revisável, nova capacidade de exportação/reprocessamento ou QA manual. Warning conhecido de SCSS: 11,98/8 KiB.

Atualização de evidências EXP-12/19 (2026-12-06): após extrair e cobrir o serializer de Analytics, `npm run check` passou com 229 TypeScript, Angular 224/224, arquitetura 9/9 e Rust 134 ativos; `npm run build` passou Angular production/Tauri Release locked. O warning SCSS existente permanece em 11,98/8 KiB. Export CSV/JSON/Markdown está testado automaticamente; a inspeção do download no WebView ainda é manual.

EXP-12 schema v29 (2026-12-06): suspensão/retomada e arquivamento/restauração reversíveis foram implementados; revisões existentes são preservadas e cartões inativos não voltam ao baralho nem aos pacotes de cartões ativos. Migration idempotente, storage 62/62, filtros Angular 6/6, `npm run check` (231 TS, Angular 225/225, arquitetura 9/9, 141 Rust ativos) e `npm run build` passaram; parser do smoke passou. Actions e smoke NSIS instalado para schema 29 ainda serão executados após publicar; QA visual/teclado fica manual.
