# KB-EXP-07 — Assistência progressiva

**Status:** PARCIAL
**Data:** 2026-12-03

## Implementado

- Preferência local de ajuda 0–4. O nível 0 apresenta somente o texto base; níveis seguintes liberam leituras/furigana disponível, vocabulário, dicas gramaticais e tradução/contexto conforme dados existentes. Conteúdo ausente permanece desconhecido, sem classificação JLPT inventada.
- Furigana pode ser revelada seletivamente no nível 1 e ocultada/revelada por token nos níveis 2–4. A ação é acessível por botão e mantém seleção de token/detalhes separada do texto original corrigível.
- Tradução permanece indisponível nos níveis abaixo de 4 e é escondida durante imersão. O texto do desafio de escuta sai do DOM enquanto está oculto e só volta após ação explícita de revelar.
- Escala da leitura japonesa de 85% a 140% persiste na preferência existente.
- Registro local de revelações é desativado por padrão e só grava após consentimento explícito. Armazena tipo, alvo opaco, nível, instante, captura, motivo e consentimento, sem texto do diálogo; deduplica por captura/tipo/alvo/nível, limita a 1.000 eventos e permite apagar com confirmação.
- A captura usa SHA-256 da ROM mais geração local de captura. Os eventos não são enviados para inferência nem tratados como evidência de aprendizagem. A EXP-08 mantém a fonte de evidência explícita e ignora exposição passiva.

## Evidência

- `npm run check`: PASS. Doctor sem requisitos obrigatórios ausentes; arquitetura 178 arquivos TypeScript; testes arquiteturais 9/9; Prettier, ESLint, Angular 160/160, rustfmt, Clippy e Rust workspace 115 passaram. Três integrações opcionais locais (OCR/Ollama) foram ignoradas.
- `npm run build`: PASS. Angular production e `cargo build -p kotobaboy-desktop --release --locked` passaram. Aviso de orçamento existente: `emulator.page.scss` 11,16 KiB/8 KiB.
- Testes novos cobrem ocultar/revelar token, consentimento e ausência de texto privado no histórico; teste preexistente cobre ausência de furigana/detalhes/tradução no nível zero.
- Revisão visual/manual fica reservada para a rodada final do usuário; nenhum screenshot ou QA instalado é declarado.

## Limitações e pendências

- Continua sem política separada por perfil/jogo: não há contrato ativo de perfil linguístico conectado ao painel. A preferência atual é local ao dispositivo.
- Modos manuais/assistidos/JLPT e adaptação automática por conhecimento não estão completos. A EXP-08 oferece evidência explícita, mas falta contrato de consulta apropriado e validação de comportamento; não inferir aprendizado pela ausência de clique.
- A seleção é por token, não por trecho/frase independente. Atalhos dedicados e pausa de estudo com restauração contextual ainda não estão implementados.
- Capturas 1024×768/1920×1080 e fluxos de teclado, troca de captura/perfil e reload dependem de QA visual/manual final.

## Recuperação e privacidade

O nível, escala e consentimento usam chaves versionadas de `localStorage`. O histórico pode ser removido pelo botão **Apagar histórico**; desativar consentimento interrompe novas gravações, sem apagar entradas existentes. Se o armazenamento local falhar, novas entradas não são mantidas. O histórico não contém texto OCR/tradução nem caminho de arquivo; o `captureId` é derivado do SHA-256 da ROM e do contador de captura local.

## Próximos passos

Concluir os contratos de modo/perfil e consulta à EXP-08, trecho/frase e pausa/restauração antes de declarar EXP-07 completa. Depois, realizar a inspeção visual e manual final. EXP-08 pode prosseguir em paralelo somente nas partes que não assumem esses contratos; não integrar adaptação automática sem um contrato explícito.

## Navegação por teclado na assistência — 2026-12-06

O painel de estudo aceita Alt+Seta esquerda/direita para selecionar o token anterior/próximo quando o evento se origina dentro do painel. A navegação respeita limites sem circular; sem seleção inicial começa pelo token da direção solicitada. O evento é prevenido e não chega ao mapeamento de teclas do emulador. Campos INPUT/TEXTAREA/SELECT e conteúdo editável são excluídos para preservar edição. A seleção reutiliza o fluxo de mouse existente, inclusive detalhe de token e furigana condicionada à política atual.

A lógica de mapeamento é pura e cobre atalhos reconhecidos, navegação comum e modificadores conflitantes. Testes focados: 2/2; arquitetura: 213 TypeScript. O lint encontrou um primeiro desenho com handler em `aside` não focável; foi corrigido para um `HostListener` no componente, que recebe apenas eventos que borbulham dos elementos focados dentro do painel, sem acrescentar parada artificial de Tab. `npm run check` passou com testes arquiteturais 9/9, Prettier/ESLint, Angular 200/200, rustfmt, Clippy `-D warnings` e 134 testes Rust (3 integrações live opcionais ignoradas). `npm run build` passou Angular production e Tauri Release. Aviso SCSS existente: emulator.page.scss 11,63/8 KiB. GitHub Actions Windows [47677091971](https://github.com/ErickG123/KotobaBoy/actions/runs/47677091971) passou no SHA `0eb25b3b4c27149e6f934eba423dfd77646a57e3`, incluindo pacote NSIS e smoke de instalação/startup schema 27.

EXP-07 segue PARCIAL: política por perfil/jogo, seleção por frase, pausa/restauração contextual, adaptação baseada em evidência e QA visual/manual permanecem.

## Modos pedagógicos — 2026-12-12

O painel agora oferece modos Manual, Assistido, Imersão, Estudo e JLPT. Manual mantém as leituras seletivas mesmo nos níveis altos; Assistido só revela automaticamente quando há opt-in para estimativas, perfil ativo e correspondência exata de lema/leitura com estado `unknown` ou `studying`; sem correspondência, mantém revelação manual. Imersão oculta a tradução no DOM. Estudo exibe leituras conforme o nível escolhido. JLPT filtra os chips de análise pelo nível de classificação que já veio do banco local; não altera o texto original e não atribui níveis ausentes. A interface informa quando o catálogo não tem classificação.

Modo e nível-alvo ficam no mesmo escopo de assistência — dispositivo, perfil ou perfil+jogo — e preservam os demais campos ao salvar uma opção. Os registros antigos em `localStorage` continuam válidos; campos ausentes recebem defaults conservadores (`manual`, `N5`). Não houve migration de banco nem nova dependência.

Testes do utilitário cobrem revelação por modo, opt-in/estimativa e filtragem JLPT exata; testes do serviço cobrem isolamento por perfil e parsing legado. `npm run check` passou em 2026-12-12: arquitetura 235 TypeScript/9 regras, Prettier, ESLint, Angular 233/233, rustfmt, Clippy `-D warnings` e 141 testes Rust ativos; três integrações live opcionais foram ignoradas. `npm run build` passou: Angular production e Tauri Release locked. O aviso SCSS existente é 11,98 KiB para budget de 8 KiB. Nenhum package/installer ou CI remoto foi gerado nesta revisão.

EXP-07 segue PARCIAL. JLPT não é atribuído pelo analisador atual (todos os testes sem classificação usam `null`); só metadados preexistentes podem aparecer. A implementação não cobre rubrica oficial JLPT, reveal por conhecimento de vocabulário não lexical ou QA visual/físico. O roteiro manual agora inclui troca de escopo, modo, perfil, jogo, target JLPT e comportamento de imersão.

## Preferências de ajuda por escopo — 2026-12-06

Adicionado seletor de escopo para o nível de assistência: dispositivo (comportamento legado), perfil, ou perfil+jogo (SHA-256 da ROM). Overrides são persistidos localmente, limitados a 256 entradas e validados na leitura. Ao mudar o contexto, o painel restaura o override existente; se não houver, aplica o nível global legado sem gravá-lo como override. Sem perfil ou identidade de jogo, o escopo solicitado recai no nível base e não cria um registro incompleto. Preferências de imersão e consentimento continuam separadas.

| Origem | Responsabilidade | Destino | Justificativa | Consumidores | Testes |
|---|---|---|---|---|---|
| `PreferencesService.assistanceLevel` | Nível legado do dispositivo e nível efetivo exibido | `PreferencesService.baseAssistanceLevel` + `ScopedAssistancePreferencesService` na feature emulator | Manter compatibilidade e evitar que nível efetivo de outro perfil vire o fallback global | Painel de estudo | Serviço: 3 testes de escopo, fallback, persistência e entrada inválida |
| `JapaneseLearningPanelComponent` | Escolha/aplicação de escopo e restauração por contexto | Mesmo componente, com estado persistido pelo serviço da feature | O componente mantém interação; serviço limita persistência local à feature | Perfil ativo do mapa de conhecimento e ROM ativa | Coberto pela suíte Angular completa; QA visual pendente |

Validação real: `npm run check` PASS (arquitetura 218 TypeScript, testes arquiteturais 9/9, Angular 208/208, lint/format, rustfmt, Clippy e workspace Rust; 3 testes de integração live opcionais ignorados). `npm run build` PASS (Angular production e Tauri Release locked); aviso conhecido de `emulator.page.scss`, 11,98 KiB para limite recomendado de 8 KiB. Não foram alterados contratos Tauri/Rust nem banco. Resta validar visualmente troca de perfil/ROM e implementar modos pedagógicos restantes, seleção por frase, pausa/restauração e adaptação segura baseada no mapa de conhecimento.

## Revelação por sentença — 2026-12-06

Adicionada seleção da sentença que contém o token ativo, reconhecendo terminações `。！？!?` e quebras de linha. O painel pode revelar ou ocultar conjuntamente as leituras efetivamente disponíveis (com furigana habilitada e nível ≥1); a seleção e ocultação individuais permanecem disponíveis. O reveal consentido gera eventos de metadados por token, com motivo `sentence-selection`, sem persistir a frase. Capturas novas limpam a revelação temporária, preservando comportamento de isolamento entre capturas.

| Origem | Responsabilidade | Destino | Justificativa | Consumidores | Testes |
|---|---|---|---|---|---|
| Segmentação por pontuação/linha | Encontrar índices contíguos da sentença do token | `utils/sentence-token-range.util.ts` | Regra pura de feature, testável e sem dependência de Angular | Painel japonês | 3 casos: pontuação japonesa, newline, texto sem terminador e seleção inválida |
| Toggle agregado de furigana | Aplicar/reverter estado visual da sentença e gravar metadados autorizados | `JapaneseLearningPanelComponent` + `AssistanceRevealService` | Mantém UI/consentimento existentes; não cria novo estado persistente nem envia frase | Painel de estudo | Histórico atualizado e teste focused de persistência do novo motivo |

`npm run check` PASS: arquitetura 220 TypeScript; 9/9 testes arquiteturais; Angular 211/211; Prettier/ESLint; rustfmt/Clippy; 134 testes Rust (3 integrações live opcionais ignoradas). `npm run build` PASS incluindo Tauri Release locked. O único aviso observado é o orçamento existente do `emulator.page.scss` (11,98 KiB/8 KiB). O commit de escopos por perfil/jogo `5dd8b1a` está publicado e a Actions correspondente foi observada em andamento; este incremento de sentença ainda aguarda publicação/CI. Permanecem pausa/restauração, modos JLPT/assistido, adaptação baseada em evidência e QA visual/manual.

## Pausa e retorno contextual — 2026-12-06

Incluído controle explícito de pausa no painel. Enquanto pausado, o conteúdo de estudo é removido do DOM; speech synthesis é cancelado, qualquer gravação local é encerrada e uma tradução em curso recebe o sinal de cancelamento existente. A seleção e revelações ficam somente em memória para retomada. Um efeito acompanha perfil, SHA da ROM e capture ID: ao mudar qualquer um desses identificadores, limpa token selecionado, furigana temporariamente revelada e override de leitura, evitando reaplicar contexto antigo. O estado de pausa não é persistido através de reload/fechamento; não há restauração automática de captura/texto privados.

| Origem | Responsabilidade | Destino | Justificativa | Consumidores | Testes |
|---|---|---|---|---|---|
| Painel de estudo ativo | Pausar/retomar conteúdo e encerrar operações em curso | `JapaneseLearningPanelComponent` | A pausa controla a experiência local, sem pausar a emulação nem criar persistência de texto | UI OCR, TTS, gravação consentida e cancelamento da tradução | Compilação Angular/template, lint e suíte completa; QA visual/funcional instalada pendente |
| Identidade de contexto de estudo | Invalidar seleção/revelações após troca de perfil, ROM ou captura | Effect no componente | Evita restauração cruzada de dados em estado vivo | Perfil ativo, ROM ativa, captura OCR | Cobertura indireta da suíte; teste manual de troca de contexto pendente |

Validação deste incremento: `npm run check` PASS (220 TypeScript, arquitetura 9/9, Angular 211/211, lint/formato, rustfmt, Clippy, 134 Rust; 3 integrações live opcionais ignoradas) e `npm run build` PASS (Angular production/Tauri Release). Aviso SCSS existente 11,98 KiB/8 KiB. A restauração é apenas em memória e mesma sessão; persistência segura através de reinicialização exigiria fonte explícita para reidratar a captura e não foi inventada. Continuam pendentes adaptação real às estimativas EXP-08, modos JLPT/assistido e QA visual/manual.

## Adaptação opcional usando EXP-08 — 2026-12-06

O checkbox de adaptação de furigana é opt-in e desativado por padrão. Ao ativar com perfil, o painel consulta `learning_estimates` já existente; a resposta pertence ao perfil consultado e é descartada se ficar obsoleta por troca de perfil, opt-out ou desmontagem. A função pura `needsAdaptiveFurigana` exige correspondência exata de `dimension=reading`, `itemType=lexeme`, lema e leitura. `unknown`/`studying` indicam necessidade de ajuda; `recognized`/`consolidated` deixam de mostrar a leitura automaticamente. Dados ausentes/desconhecidos pelo contrato retornam `null` e preservam o modo manual. A seleção e revelação manual sobrepõem a regra; o modo não gera eventos/evidência automaticamente, e histórico do usuário continua com opt-in separado.

| Origem | Responsabilidade | Destino | Justificativa | Consumidores | Testes |
|---|---|---|---|---|---|
| Estimativas do mapa de conhecimento | Identificar estado explícito de leitura do perfil | `utils/adaptive-furigana.util.ts` | Correspondência sem dependência de Angular/IPC e sem inferência para tokens sem item | Painel de estudo via API pública da feature `knowledge-map` | 3 casos: statuses, falta de correspondência e outras dimensões/leitura |
| Consulta de estimativas | Obter estimativas sem bloquear UI e rejeitar respostas obsoletas | Effect local do painel, usando `KnowledgeMapService.estimates` | Reutiliza comando Tauri existente, sem nova API ou persistência | Perfil ativo e furigana do painel | Coberta por compilação/suíte; revisão live perfil/troca permanece manual |

`npm run check` PASS (arquitetura 222 TypeScript, 9/9 estruturais, Angular 214/214, lint/formato, Rust fmt/Clippy, 134 testes Rust; 3 live opcionais ignorados). `npm run build` PASS incluindo Tauri Release locked; aviso SCSS do emulador 11,98/8 KiB. Actions para escopos `5dd8b1a`, sentença `7227623` e pausa `ab0ff2d` completaram Success nos runs 47679824293, 47680402390 e 47681121795. Run 47682025633 (adaptação, `77208f5`) permanece In progress na consulta mais recente. Os testes live Ollama não fazem parte desta feature, mas foram executados em separado: `KOTOBA_TEST_OLLAMA_MODEL=qwen2.5:3b cargo test -p kotobaboy-translation-runtime --test live_ollama --locked -- --ignored`, PASS 2/2. Docker estava sem containers e nenhuma validação do projeto depende dele neste conjunto.
