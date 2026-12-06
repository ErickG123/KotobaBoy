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
