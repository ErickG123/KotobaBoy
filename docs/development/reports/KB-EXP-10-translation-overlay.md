# KB-EXP-10 — Overlay de tradução

**Status:** PARCIAL
**Data:** 2026-12-03

## Inventário e implementação

- O emulador já exibia OCR, análise morfológica e tradução local no painel de estudo. A região do OCR vem de uma seleção do framebuffer original e os screenshots/gravações leem diretamente o canvas.
- A EXP-10 adiciona preferências `OverlayPreferences` locais por SHA de ROM: modo desligado/tradução/bilíngue, posição superior/inferior, opacidade, tamanho, largura e TTL. O padrão é desligado.
- Um `OverlayPayload` contém ROM, sessão ativa, geração de captura, texto japonês de origem, tradução, região e expiração. A exibição valida sessão, ROM, texto, geração, TTL e nível de assistência 4. OCR novo, edição do texto, troca de ROM, reset, rewind, import de estado e destruição da página invalidam o payload.
- `Alt+T` alterna a exibição temporária quando há resultado válido. O overlay usa HTML/CSS DOM sobre `.screen-stage`, não altera canvas/VRAM e tem `pointer-events: none`. Tela cheia mantém a camada posicionada em percentuais com safe area.
- Captura PNG e gravação WebM continuam lendo o canvas bruto, sem overlay. Nenhum framebuffer extra é enviado nem um novo worker foi criado.

## Requisito → evidência

| Requisito | Implementação | Evidência |
|---|---|---|
| Overlay opcional que não encobre por padrão | Preferência desligada; posição acima/abaixo e largura ajustável | Build Angular/Tauri; QA visual manual pendente |
| Legenda bilíngue e atalho temporário | Modos tradução/bilíngue, Alt+T e TTL local | Teste utilitário para gating de conteúdo; interação real pendente |
| Dados atuais e não resultado antigo | Payload vinculado a ROM/sessão/geração/texto/TTL e assistência nível 4 | `overlay-payload.util.spec.ts` cobre sucesso, sessão/generation/texto divergentes, expiração, nível inferior e modo oculto |
| Canvas bruto para OCR, screenshot e gravação | Overlay em elemento DOM separado; serviços existentes continuam usando canvas | Revisão do caminho `recognizeCrop`, `captureScreenshot` e `EmulatorRecordingService`; nenhum screenshot visual foi coletado nesta fase |
| Preferências por ROM | Storage local versionado por SHA-256 | Implementado; persistência e isolamento precisam de QA no WebView real |

## Validação executada

- `npm run check`: passou em 2026-12-03. Doctor, arquitetura em 79 arquivos TypeScript/9 regras, Prettier, lint, 42/42 testes Angular, rustfmt, Clippy com `-D warnings` e workspace Rust (74 passaram). Três testes de integração opcionais foram ignorados por dependerem de Manga OCR/Python ou Ollama/modelo local.
- `npm run build`: passou com bundle Angular production e Tauri Release locked.
- Aviso de orçamento Angular: `emulator.page.scss` agora mede 10,72 KiB para limite de 8 KiB; era 9,64 KiB antes do overlay desta fase. Não bloqueia o build, mas deve ser reduzido ou o CSS extraído numa fase de refinamento.
- `git diff --check`: passou; Git emitiu apenas avisos de normalização CRLF/LF em arquivos existentes.
- Nenhum desktop real foi aberto para QA, conforme a rodada manual reservada ao usuário. O estado físico da saída de áudio não afeta as verificações visuais/funcionais; somente ouvir o som requer desmutar a saída.

## Limitações e pendências

- Ainda não há tooltip por token, camada de furigana, posicionamento por arraste, suporte confiável a layout da caixa de diálogo/ROI, seleção/ordenação de várias regiões ou identificação exata de frame nativo. A geração é por nova captura e invalidação do conteúdo, não um número de frame do core.
- Preferências ficam por jogo no armazenamento local do WebView, sem perfis múltiplos de usuário. Não há captura PNG com overlay opt-in; PNG e WebM permanecem sempre sem a camada.
- Não foi medido FPS/latência comparando overlay ligado/desligado; os testes unitários não demonstram DPI 100–200%, resize, fullscreen, teclado ou comportamento visual sobre gameplay. Essas verificações estão no guia manual ao final do trabalho.
- A assistência em nível inferior a 4 impede tradução sobreposta mesmo se uma preferência persistida pedir para exibi-la.
- Não há mudança de schema SQLite. Rollback reverte os arquivos da feature/overlay; as chaves `kotobaboy.emulator.overlay.v1:<sha>` podem ser apagadas nas ferramentas de armazenamento do WebView se necessário.

## Decisão

**PARCIAL.** O fluxo de legenda temporária e bilíngue está integrado, protegido contra resultados de sessão/texto antigos e sem compor sobre o framebuffer usado em OCR/captura. Não declarar a fase concluída até testar o desktop real, validar o layout com jogo em andamento e cobrir os itens de tooltip, furigana, frame e export destacados acima.


## Follow-up de contraste e persistência — 2026-12-03

- Preferências locais da legenda agora incluem contraste padrão/alto, com classe CSS de alto contraste independente do canvas do jogo. A ação Restaurar padrão redefine modo, posição, contraste, opacidade, tamanho, largura e duração para o jogo ativo.
- A leitura/escrita do storage compartilha normalização: chaves ROM inválidas não são usadas, JSON malformado volta ao padrão, preferências antigas sem contraste recebem o padrão e valores numéricos são limitados também na gravação.
- Novo teste do serviço cobre isolamento por hash de ROM, modo bilíngue, contraste, valores fora de faixa, JSON inválido e rejeição de chave inválida.
- Validação: npm run check passou com arquitetura 129 arquivos TypeScript/9 testes, Angular 63/63, e Rust workspace 89 testes passaram com três integrações opcionais ignoradas. npm run build passou Angular production e Tauri Release locked.
- Aviso atual de estilo: emulator.page.scss 10,90 KiB versus budget 8 KiB. A build e os testes não substituem QA visual com DPI, fullscreen e leitor de tela; esses itens permanecem no roteiro final.

Status PARCIAL. Tooltip contextual por token, furigana seletivo na camada, arraste livre, ROI/layout confiável, composição de screenshot opt-in e medições pareadas de FPS/latência continuam sem implementação ou evidência. Preferências continuam locais por ROM no perfil do WebView; não houve migração SQLite.

## Follow-up — tooltips e furigana por token

- A legenda bilíngue segmenta a origem com `startUtf16`/`endUtf16` dos tokens analisados. O utilitário valida offsets inteiros, limites, não sobreposição e igualdade exata entre a fatia e `surface`; texto sem associação válida permanece literal.
- Tokens com metadados mostram dica nativa de leitura, lema e classe gramatical ao passar o mouse ou receber foco. Tab alcança os tokens interativos. Furigana pode ser ativado por checkbox e aparece apenas quando há leitura, nunca inventada para texto sem token/leitura.
- A preferência `showFurigana` fica no mesmo armazenamento local isolado por SHA da ROM; dados antigos recebem `false` pelo normalizador. Pointer events dos spans interativos não iniciam a seleção de ROI.
- Testes novos cobrem reconstrução sem perda do texto, caracteres suplementares em índices UTF-16, mismatch de OCR, sobreposição e limites inválidos, além da normalização da preferência.
- Requisito → evidência: furigana/tooltip ficam implementados no DOM bilíngue; leitura visual, DPI, tela cheia, leitor de tela e efeito sobre seleção de ROI ainda aguardam QA no desktop real.

Status permanece **PARCIAL**: arraste, layout/ROI confiável, frame ID nativo, screenshot com overlay opt-in e medições pareadas de FPS/latência não foram entregues; QA visual final segue reservado.
### Validação do follow-up — 2026-12-03

- `npm run check`: PASS. Arquitetura em 180 arquivos TypeScript; 9/9 regras arquiteturais; Prettier e lint; 162/162 testes Angular; rustfmt, Clippy com `-D warnings` e testes do workspace Rust passaram. Dois testes live de Ollama foram ignorados por exigirem servidor e modelo local.
- `npm run build`: PASS. Angular production e `cargo build -p kotobaboy-desktop --release --locked` concluíram. O caminho `target/third-party-resources` existe e a compilação standalone não reproduziu o erro de resource ausente. O build Angular mantém aviso não bloqueante de `emulator.page.scss`: 11,63 KiB para orçamento de 8 KiB.
- `git diff --check`: PASS. O workflow `.github/workflows/windows.yml` cria o diretório antes do passo Cargo Release. CI remoto não foi executado nesta validação.

## Posicionamento livre e acessível do overlay — 2026-12-06

A legenda agora possui um controle “Mover” com pointer capture para arraste e foco de teclado. As setas deslocam 2% por ação; ponteiro e teclado interrompem propagação para não iniciar seleção de ROI nem registrar input do jogo. A posição é limitada com base nas dimensões reais do overlay e do stage, mantendo a caixa dentro da área visível. A preferência livre é persistida por hash da ROM apenas ao concluir o arraste; posições antigas acima/abaixo e a preferência de presets seguem válidas até movimento explícito. Escolher acima/abaixo ou restaurar padrão retorna ao comportamento CSS anterior.

`clampOverlayPosition` é pura e testada para limites, overlay maior que stage, geometria inválida e coordenadas não finitas. Serviço cobre normalização e migração implícita de preferências antigas sem campos de posição. Testes focados passaram 8/8, arquitetura passou com 215 TypeScript e ESLint passou. Validação completa e build ainda pendentes. QA visual em janela, DPI, fullscreen e durante seleção de ROI continua necessário.

A fase EXP-10 permanece PARCIAL por ausência de ID exato do frame nativo, captura PNG com overlay opt-in, validação manual de layout e medições de FPS/latência pareadas.

## Identidade do frame de origem — 2026-12-06

Esta atualização substitui a pendência anterior de identificação do frame nativo. O pacote binário de `read_latest_frame` já carregava o contador `sequence` produzido pelo runtime; Angular agora o lê junto com o frame apresentado. A seleção de ROI captura essa sequência e as dimensões no mesmo instante em que inicia OCR, antes de qualquer `await`, e a tradução conserva a sequência no payload do overlay. `save_dialog` persiste a referência como `dialogs.frame_sequence`, devolvida por `list_dialogs`; capturas antigas permanecem com valor nulo. Screenshots locais passam a guardar também a sequência e a geração da sessão para desambiguar resets/reaberturas da mesma ROM.

A migration aditiva v27→v28 preserva diálogos anteriores; o teste abre banco v27 com conteúdo existente e confirma migração, retenção do texto e `frameSequence = null`. O teste de proveniência grava e lê a sequência 118. O `frameSequence` limita-se a inteiros representáveis com segurança no transporte SQLite/JavaScript; se o runtime ultrapassar esse limite, a UI deixa a referência ausente em vez de atribuir um identificador inexato. Isso associa a captura ao frame de origem, mas não implementa composição PNG do overlay.

Validação em 2026-12-06: `npm run check` passou com 225 arquivos TypeScript, arquitetura 9/9, Angular 217/217 em 59 arquivos, lint/formato, rustfmt, Clippy `-D warnings` e workspace Rust (135 testes ativos; 3 integrações live opcionais ignoradas). `npm run build` passou com Angular production e Tauri Release; aviso SCSS existente do emulador em 11,98/8 KiB. O build e os testes não substituem QA visual de layout/DPI/tela cheia. A composição opt-in de PNG, inspeção no desktop instalado e medições pareadas de FPS/latência continuam pendentes.

### PNG com legenda sob opt-in — 2026-12-06

Uma opção desmarcada por padrão inclui a legenda visível na próxima captura PNG, sem incluir o handle “Mover”. O adapter clona os nós da legenda e seus estilos computados para um `foreignObject` SVG e compõe a rasterização em um canvas separado; mapeia a área `object-fit: contain` para o tamanho nativo do canvas e deixa o canvas do emulador intacto para OCR/gravação. O bitmap temporário é liberado também em falhas de desenho. A opção se consome na tentativa de captura. Testes cobrem preservação de japonês/tradução, remoção do controle de arraste, posição, proporção com letterbox e rejeição de geometria nula (3/3). WebView2 real e comportamento visual ainda precisam de QA manual.

Validação em 2026-12-06 após os dois incrementos: `npm run check` passou com 227 arquivos TypeScript, arquitetura 9/9, Angular 220/220 em 60 arquivos, lint/formato, rustfmt, Clippy `-D warnings` e workspace Rust (135 testes ativos; 3 integrações live opcionais ignoradas). Teste focado inicial do adapter: 2/2; teste de letterbox adicionado depois: adapter 3/3. `npm run build` passou após o refinamento de letterbox, com Angular production e Tauri Release. Aviso SCSS existente do emulador em 11,98/8 KiB. O build e os testes não substituem QA visual da composição/DPI/tela cheia. Inspeção no desktop instalado e medições pareadas de FPS/latência continuam pendentes.

As Actions 47685457281 e 47687084996 falharam exclusivamente no smoke NSIS de instalação/startup. A inspeção da etapa 30 encontrou uma condição que esperava schema 27 enquanto o mesmo script validava schema 28 após a migration v27→v28; o app não inicializava porque o smoke esperava a versão anterior. A condição foi corrigida para 28. Nova execução remota ainda é necessária para confirmar pacote, instalação e startup.

EXP-10 permanece **PARCIAL**. O frame OCR e o payload de legenda têm identidade de sessão + sequência nativa; screenshot exportado permanece bruto por padrão, com composição disponível somente após opt-in explícito por captura.

Validação concluída: `npm run check` passou com arquitetura 215 TypeScript, testes arquiteturais 9/9, Prettier/ESLint, Angular 205/205, rustfmt, Clippy `-D warnings` e 134 testes Rust; 3 integrações live opcionais foram ignoradas. `npm run build` passou com Angular production e Tauri Release. O primeiro build Angular detectou 12,06 KiB, acima do teto fatal de 12 KiB; combinei a regra de foco do handle com a já existente para tokens, sem ampliar o orçamento. O build final passou com 11,98 KiB (warning permanece acima de 8 KiB). `npm run format:check` e `git diff --check` também passaram. CI remoto do incremento será verificado após o push.
