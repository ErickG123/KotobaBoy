# Pendências atuais — KotobaBoy

**Atualizado em:** 2026-12-04
**Escopo:** situação do workspace após o incremento atual de Timeline, Companion e recomendações. Este arquivo resume o que ainda exige código, decisão, dados, ambiente ou validação; não declara concluído o que só foi coberto por testes automatizados.

## Estado do workspace

- Branch: `main`, sincronizada com `origin/main` após publicação. Commits desta retomada: `646c763` (snapshot EXP-14), `3981743` (chat local EXP-15), `1000270` (documentação EXP-15).
- Commits desta leva incluem metadados/filtros de timeline, backup antes de restaurar slot, histórico Companion opt-in, retorno a snapshots retidos, export de snapshot da EXP-14 e conversa local opcional Ollama da EXP-15.
- `npm run check` passou (190 arquivos TypeScript, arquitetura 9/9, Angular 177/177, Rust fmt/Clippy/workspace); três integrações opcionais live foram ignoradas. `npm run build` passou Angular production e Tauri Release. O build mantém aviso de SCSS do emulador: 11,63 KiB para budget de 8 KiB.
- A validação remota Actions `47318048867` é do SHA `a0dc683` e verifica schema v25. Não comprova a mudança local schema v26; CI remoto, NSIS e instalação/upgrade do estado atual seguem pendentes.
- Nenhum QA visual, físico ou de instalação foi executado nesta leva. Consulte [matriz de aceitação](acceptance-matrix.md), [status de desenvolvimento](status.md), [roteiro de QA](../qa/KotobaBoy-uso-e-roteiro-de-QA.md), [pendências da expansão](../roadmap/expansao/PENDENCIAS.md) e os relatórios por fase para evidências detalhadas.

## Pendências por fase

| Fase | Estado atual | O que falta |
|---|---|---|
| EXP-00 Runtime | Parcial | Reconfirmar áudio audível no build atual; testar volume/mute, pausa, reset, troca de ROM, desconexão e latência em dispositivo real; QA visual de OCR durante emulação; benchmark pareado reproduzível. |
| EXP-01 Emulação | Parcial | Testes instalados/visuais de vídeo, SRAM e slots após fechar/reabrir; gamepad físico, conexão/desconexão, foco e QA de controles. |
| EXP-01A Gravação e cheats | Parcial | Fluxo de áudio A/V e QA de playback/resultado gravado; validação manual do comportamento instalado. |
| EXP-02 Detecção de diálogo | Parcial | Corpus de jogo autorizado e rotulado para medir precisão/recall; QA visual de regiões e fluxo de jogo. |
| EXP-03 OCR Lab | Parcial | Corpus holdout autorizado, comparação real de engines e evidência de melhoria; glifo aprendido não pode ser inferido sem amostra/rótulo adequado. |
| EXP-04 Perfis avançados | Parcial | Extração de memória/tiles/hooks depende de API mGBA segura e comprovada; fixture runner/catálogo e QA visual permanecem. |
| EXP-05 Memória de tradução | Parcial | QA visual e de rollback/importação. Provider remoto só deve ser comparado após decisão e aprovação de dados/provider. |
| EXP-06 Contexto e evidências | Parcial | Merge/split/conflito de entidades, isolamento por perfil, histórico de atribuições, linhagem de branch/saves e QA visual. Antisspoiler não pode remover conhecimento prévio de modelos. |
| EXP-07 Assistência progressiva | Parcial | Política por perfil/jogo, seleção em nível de sentença, pausa/restauração de estudo, adaptação por conhecimento e QA visual. |
| EXP-08 Mapa de conhecimento | Parcial | Export/import, política de fuso, ligação automática com EXP-07/SRS e QA visual. |
| EXP-09 Gramática | Parcial | Corpus rotulado e revisão linguística humana para ampliar cobertura de morfologia, honoríficos e dialetos; QA visual. |
| EXP-10 Overlay | Parcial | Posicionamento por arraste, ID exato de frame nativo, export de screenshot com overlay e QA de DPI/tela cheia em app instalado. |
| EXP-11 Áudio japonês | Parcial | Voz audível real, permissões/microfone e ducking durante gameplay; waveform/export/cache dependem de API/engine apropriada. |
| EXP-12 Exercícios | Parcial | Rubrica humana para interpretação/contexto, fuso/DST no calendário, reprocessamento/export de tentativas, mídia e QA de teclado/Anki/áudio. |
| EXP-12A Escrita | Parcial | Calibração humana de amostras e QA de toque/caneta, foco e cartões em fluxo visual. |
| EXP-13 Timeline | Parcial | Branches/linhagem reais após load/rewind, links diretos para mídia, precisão subsegundo e QA manual. Já existem eventos de sessão, filtros/grupos, dez snapshots retidos por slot e retorno validado a snapshot com backup prévio de três gerações. Não há replay por timestamp. |
| EXP-14 Recomendações | Parcial | Export JSON versionado reprodutível agora cobre corpus limitado, evidências lexicais relevantes do perfil, métricas e versão dos algoritmos; ainda não há retenção interna/import. Faltam dados licenciados/proveniência para sentido lexical, JLPT e gênero, métricas de jogo inteiro, avaliação pedagógica humana e QA do export. A amostra não comprova dificuldade/compreensão. |
| EXP-15 Companion | Parcial | Chat Ollama opt-in somente em loopback, modelo e contexto revistos antes do envio; consentimento separado para incluir conversa anterior e para salvar histórico local. Stream/cancelamento/timeout e limites de tokens estão implementados. Faltam QA instalado com servidor/modelo real, revisão de privacidade/fluxo de consentimento e avaliação rubricada das respostas. Histórico local continua limitado, exportável e apagável. |
| EXP-16 Developer Studio | Parcial | APIs/fixtures nativas verificadas para memória, tiles/sprites/paletas, hooks, frame/IPC e CER; não apresentar CPU/RSS sem medição real. Faltam perfil de desempenho e QA da UI. |
| EXP-17 Component Manager | Parcial | Catálogo versionado confiável com origem, integridade/licença e instalação/update/remove transacionais com rollback; inventário completo/cleanup só após política de retenção e QA. |
| EXP-18 Extensões | Parcial | Plugins externos permanecem bloqueados até sandbox Windows, host mediation, limites e grants revogáveis comprovados. Faltam SDK/manifestos executáveis e testes de isolamento. |
| EXP-19 Analytics | Parcial | Fonte confiável para tempo ativo e calendário por fuso/DST, além de QA de export/fuso. Não inferir compreensão de eventos ausentes ou taxa de acerto não registrada. Agregados atuais usam dias UTC. |
| EXP-20 Backup/portabilidade | Parcial | Backup de arquivos externos, Portable Mode, política de retenção e modo offline global; testes de interrupção/recuperação e QA instalado. O `.kbbackup` atual contém SQLite, não ROMs/saves/mídia/cache/modelos. |
| EXP-20A Transferência/mobile | Parcial | Merge causal SRS no desktop, importação de histórico mobile, transporte/pareamento com autenticação e revogação, resolução de conflitos e QA em dispositivo/HTTPS/offline/acessibilidade. O sync manual linear entre companions mobile já existe; ramos conflitantes são recusados. |
| EXP-21 Fontes de conteúdo | Parcial | API de domínio comum `ContentSource`/`ContentCapture`, proveniência e integração explícita de evidência; definir lifecycle de imagem sem persistir arquivos originais implicitamente. |
| EXP-21A Leitura paginada | Parcial | QA real de WebView/CSP/workers, PDF/EPUB/CBZ japoneses, OCR, áudio, cartões, acessibilidade e instalação. Arquivos de origem continuam voláteis; tradução do leitor é local e opt-in. |
| EXP-21B SNES | Bloqueada | Revisão de licença/distribuição do core, ABI/build Windows e fixture homebrew autorizada. Não há suporte anunciado. |
| EXP-21C Nintendo DS | Bloqueada | Revisão de licença, firmware autorizado, ABI Windows, fixture/dispositivo homebrew, duas telas e toque. Não há suporte anunciado. |
| EXP-22 Qualidade/CI | Parcial | Rodar Actions atualizado para schema v26, smoke NSIS atual, upgrade sobre instalação existente, QA desktop/físico/acessibilidade e benchmark pareado. O run existente cobre v25. |
| EXP-23 Release | Bloqueada | Dependente dos gates EXP-22, instalação/upgrade, assinatura, revisão legal, QA físico e aceitação. Não há pacote publicado, tag ou release. |

## Rodada final de validação humana

Os itens abaixo exigem app instalado, hardware, conteúdo autorizado ou observação direta e não são substituídos por testes unitários/build:

- vídeo/interação GB, GBC e GBA; SRAM e save slots depois de fechar/reabrir;
- gamepad físico, áudio audível no build atual, controles de dispositivo e latência;
- captura/correção OCR na UI, foco/teclado/acessibilidade e continuação de áudio/emulação durante inferência;
- escrita com toque/caneta, leitor e conteúdo japonês real, PDF/EPUB/CBZ, workers/CSP e fontes locais;
- Companion e providers apenas com consentimento e conteúdo de teste apropriado;
- backup/restore após interrupção, instalação limpa/upgrade, NSIS do schema atual, múltiplos monitores/DPI e PWA em HTTPS/dispositivo;
- benchmark antes/depois nas mesmas condições e revisão legal/assinatura antes de release.

## Próxima retomada

Ao retomar, siga [RETOMADA-APOS-LEVA-TIMELINE-COMPANION-2026-12-04.md](../roadmap/expansao/prompts/RETOMADA-APOS-LEVA-TIMELINE-COMPANION-2026-12-04.md). Antes de agir, confira branch, status e commits; este documento é um resumo e os relatórios de cada fase são a evidência detalhada.

## Publicação desta leva

Em 2026-12-04, os commits `646c763`, `3981743` e `1000270` e os commits finais de documentação foram enviados para `origin/main`; o primeiro push avançou `main` de `48e1d98` para `1000270`. O workspace ficou limpo após a publicação final. O usuário pediu para pausar as atualizações e melhorias depois desta leva; não retome desenvolvimento sem nova solicitação.
