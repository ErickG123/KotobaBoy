# Prompt de retomada — após a leva Timeline e Companion

Retome o desenvolvimento do KotobaBoy a partir do estado atual deste workspace. Antes de editar, leia `AGENTS.md`, este prompt, `docs/development/status.md`, `docs/development/acceptance-matrix.md`, `docs/roadmap/expansao/PENDENCIAS.md`, `docs/qa/KotobaBoy-uso-e-roteiro-de-QA.md` e os relatórios/prompts das fases que for tocar. Confira `git status`, branch e histórico; preserve qualquer mudança local. Não use `reset`/`clean` destrutivo.

## Estado ao pausar — 2026-12-04

- Branch `main`; a leva atual foi commitada localmente. Não houve push. Commits mais recentes, em ordem:
  - `032f338 feat(timeline): record emulator history metadata`
  - `8a330a4 feat(timeline): filter and group events by session`
  - `b4e1754 fix(emulator): back up state before slot restore`
  - `ccbdd6b feat(companion): add opt-in local conversation history`
  - `7b6a33b feat(timeline): restore retained save snapshots`
  - `c7179dd docs(companion): update local history status`
- A documentação restante desta pausa pode estar em um commit de documentação subsequente a este prompt. Sempre confira o histórico e a árvore antes de assumir um SHA.
- EXP-13: schema v25→v26 adiciona eventos de início/fim de sessão e metadados de screenshot, save slot e rewind em memória. A timeline filtra por sessão, agrupa por sessão/dia, preserva ordenação estável e não mistura sessões órfãs em filtro por ROM. Os dez snapshots mais recentes de cada slot são mantidos. A ação da timeline restaura apenas referência nomeada retida, depois de verificar ROM, arquivo regular/limite e identidade KBST2; o estado atual é salvo em recovery com três gerações antes do load. Não existe replay por timestamp nem branch explícito de eventos. Imagens e bytes de estado ficam fora do SQLite.
- EXP-15: histórico Companion opt-in, desligado por padrão, armazenado localmente e isolado por perfil + SHA de jogo; máximo 50 mensagens/512 KiB, exportação JSON explícita, exclusão e validação da estrutura/citações. Não foi adicionado provider generativo nem envio de dados.
- Validação de código da leva: `npm run check` passou com arquitetura 188 arquivos TypeScript/9 regras, Angular 172/172, lint/formato, rustfmt, Clippy e workspace Rust; três integrações OCR/Ollama opcionais foram ignoradas. `npm run build` passou com Angular production e Tauri Release locked. Aviso conhecido: SCSS do emulador 11,63 KiB contra budget 8 KiB. `git diff --check` passou antes dos últimos ajustes documentais.
- Evidência remota existente (`47318048867`, SHA `a0dc683`) é anterior a schema v26; não trate como validação remota da leva atual. Não houve push, NSIS de v26, instalação nem QA visual/físico nesta leva.

## Próximo trabalho

1. Continue pelas fases EXP-14 a EXP-21A, consultando o prompt e relatório de cada fase antes de alterar código. Faça uma auditoria objetiva do estado atual e implemente somente trabalho local sustentado por APIs, dados, licenças e permissões disponíveis. Se uma fase não tiver alteração segura possível, atualize evidência e registre a condição concreta que a desbloqueia antes de seguir para a próxima fase independente.
2. EXP-14 continua parcial: a recomendação usa amostras limitadas de diálogos capturados, conhecimento do perfil, lema/leitura, objetivo e faixa. Snapshot JSON versionado com corpus tokenizado e evidências relevantes do perfil agora pode ser exportado sob confirmação; não há histórico interno/import. Não invente senseKey, frequência por sentido, JLPT ou gênero de fala sem dados licenciados/proveniência. Métricas de jogo inteiro, validação pedagógica e QA do export faltam; ranking não comprova dificuldade nem compreensão.
3. EXP-15 continua parcial: consulta local estruturada e histórico opcional estão feitos. Provider conversacional requer decisão explícita de provider/escopo/consentimento e política de dados, além de streaming/cancelamento/timeout/custo e fixtures rubricadas. Não envie diálogo/contexto ao modelo sem opt-in explícito.
4. EXP-16/17/18 continuam parciais: não invente Memory Explorer, tiles/sprites/paletas, hooks, CPU/RSS ou CER sem API nativa/medição verificável; não habilite instalação/remoção de componentes sem catálogo confiável e transação segura; não execute plugins de terceiros sem sandbox Windows, host mediation, limites e revogação verificáveis.
5. EXP-19 continua baseada em eventos observados em UTC. Tempo ativo, compreensão e calendário por fuso/DST não têm fonte de verdade atual; implemente somente após identificar sinal e política corretos, sem deduzir compreensão por ausência de erro.
6. EXP-20 continua com backup/restore do SQLite somente. Arquivos externos, Portable Mode, retenção e Offline Mode global exigem inventário, política e recuperação testada. EXP-20A tem export/import manual e PWA local com merge causal linear; desktop SRS merge, import de histórico mobile, pareamento/transporte seguro e QA de dispositivo permanecem.
7. EXP-21/21A já têm fontes locais TXT/PNG/PDF/CBZ/EPUB, OCR/regiões, posição por perfil, cartões explícitos, TTS local e tradução local opt-in no leitor. API comum `ContentSource`/`ContentCapture`, proveniência/evidência integrada e lifecycle de imagem continuam limitados; arquivos originais não devem persistir sem política explícita. QA real de WebView/CSP/workers/PDF/EPUB/CBZ/OCR/acessibilidade continua.
8. EXP-13 ainda tem branches reais/linhagem após load/rewind, links diretos de mídia e precisão subsegundo. Não implemente replay a partir de timestamp. Snapshots removidos devem continuar claramente indisponíveis e restauração deve manter validação e backup prévio.
9. EXP-21B/21C permanecem bloqueadas até seleção/revisão de licenças, ABI/build, firmware autorizado quando aplicável e fixtures homebrew/dispositivo. EXP-22 segue parcial por CI atualizado, NSIS smoke schema v26, upgrade, QA de hardware/acessibilidade e benchmark pareado. EXP-23 segue bloqueada por esses gates, assinatura/revisão legal e aceitação. Não publique nem crie release/tag.

## Processo e encerramento

- O usuário autorizou commits locais por etapa, sem push. Faça commits pequenos após cada incremento validado. Não descarte alterações preexistentes.
- Para comportamento novo, crie testes. Antes de concluir alterações integradas, execute os comandos aplicáveis de `AGENTS.md`, incluindo `npm run check` e `npm run build`; registre comandos/resultados reais, limitações e próximos passos no relatório `KB-XX.md` e atualize `status.md`, `acceptance-matrix.md`, `PENDENCIAS.md` e QA quando afetados.
- A inspeção visual, instalada, física, de acessibilidade, hardware, WebView sob carga, upgrade e benchmark foi adiada pelo usuário para a rodada final. Não alegue aprovação sem evidência observada. Faça todo o trabalho de código/docs local que seja viável antes de parar; então liste os gates externos restantes e gere um prompt de retomada atualizado. Não faça push.
