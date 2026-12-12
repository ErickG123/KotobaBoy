# Pendências atuais — KotobaBoy

**Atualizado em:** 2026-12-12
**Escopo:** resumo vivo das pendências após os incrementos de Timeline, Companion, recomendações, Analytics e SRS. Os registros históricos abaixo mantêm as datas originais; este resumo atualiza apenas a situação vigente com base na matriz, status e relatórios mais recentes.

## Estado do workspace

- Branch `main`, worktree limpo e sincronizado com `origin/main` no commit de documentação `f815c3c`; o incremento de código EXP-14 está no commit `0814354`.
- No código local atual, `npm run check` passou com arquitetura 233 TypeScript, Angular 229/229, Rust 141 testes ativos e três integrações live ignoradas; `npm run build` passou Angular production e Tauri Release. O aviso conhecido de SCSS do emulador permanece em 11,98 KiB para budget de 8 KiB.
- Separadamente, integração Rust do Ollama local `qwen2.5:3b` passou 2/2 (tradução loopback e cancelamento em streaming); ela não valida o chat EXP-15 nem a UI instalada. Live OCR continua não executado nesta rodada.
- GitHub Actions [47694056053](https://github.com/ErickG123/KotobaBoy/actions/runs/47694056053) concluiu com sucesso no SHA `0e6469b9923f376e65293174db2d3531ca483790`, incluindo pacote NSIS e instalação/startup smoke isolados para schema v29. Isso não cobre as alterações locais de importação de snapshot nem upgrade sobre uma instalação preexistente.
- Actions [47695580785](https://github.com/ErickG123/KotobaBoy/actions/runs/47695580785) passou no SHA `0814354572495e850097620032e1c31e63696c57`, incluindo importação de snapshot; o run `47694056053` passou no HEAD base schema v29. O run `47695842831` de documentação ainda estava em execução e não altera o resultado da validação do código.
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
| EXP-07 Assistência progressiva | Parcial | Modos Manual, Assistido, Imersão, Estudo e JLPT estão disponíveis; preferências usam escopo dispositivo/perfil/perfil+jogo. Falta QA visual/manual e proveniência de dados JLPT; classificações ausentes seguem sem estimativa inventada. |
| EXP-08 Mapa de conhecimento | Parcial | Política por perfil/fuso, export/import e ligação opt-in de revelação identificada foram implementados. Permanecem ligação automática segura para revelações sem identidade lexical, visual QA e avaliação humana dos limites da projeção. |
| EXP-09 Gramática | Parcial | Corpus rotulado e revisão linguística humana para ampliar cobertura de morfologia, honoríficos e dialetos; QA visual. |
| EXP-10 Overlay | Parcial | Posicionamento por arraste, ID exato de frame nativo, export de screenshot com overlay e QA de DPI/tela cheia em app instalado. |
| EXP-11 Áudio japonês | Parcial | Voz audível real, permissões/microfone e ducking durante gameplay; waveform/export/cache dependem de API/engine apropriada. |
| EXP-12 Exercícios | Parcial | Agenda SRS v2 usa dias civis no fuso IANA do perfil com regras DST determinísticas; schema v29 permite suspender/arquivar e restaurar cartões sem apagar eventos. Permanecem revisão humana das rubricas/contexto, reprocessamento de tentativas, suporte de mídia e QA de teclado/Anki/áudio. |
| EXP-12A Escrita | Parcial | Calibração humana de amostras e QA de toque/caneta, foco e cartões em fluxo visual. |
| EXP-13 Timeline | Parcial | Branches/linhagem reais após load/rewind, links diretos para mídia, precisão subsegundo e QA manual. Já existem eventos de sessão, filtros/grupos, dez snapshots retidos por slot e retorno validado a snapshot com backup prévio de três gerações. Não há replay por timestamp. |
| EXP-14 Recomendações | Parcial | Export JSON versionado reprodutível e importação limitada para consulta somente leitura estão implementados; o snapshot nunca altera perfil/ranking ou persistência. Não há retenção interna. Dados licenciados/proveniência para sentido lexical, JLPT e gênero, métricas de jogo inteiro, avaliação pedagógica humana e QA do export/import continuam pendentes; a amostra não comprova dificuldade/compreensão. |
| EXP-15 Companion | Parcial | Chat Ollama opt-in somente em loopback, modelo e contexto revistos antes do envio; consentimento separado para incluir conversa anterior e para salvar histórico local. Stream/cancelamento/timeout e limites de tokens estão implementados. Faltam QA instalado com servidor/modelo real, revisão de privacidade/fluxo de consentimento e avaliação rubricada das respostas. Histórico local continua limitado, exportável e apagável. |
| EXP-16 Developer Studio | Parcial | APIs/fixtures nativas verificadas para memória, tiles/sprites/paletas, hooks, frame/IPC e CER; não apresentar CPU/RSS sem medição real. Faltam perfil de desempenho e QA da UI. |
| EXP-17 Component Manager | Parcial | Catálogo versionado confiável com origem, integridade/licença e instalação/update/remove transacionais com rollback; inventário completo/cleanup só após política de retenção e QA. |
| EXP-18 Extensões | Parcial | Plugins externos permanecem bloqueados até sandbox Windows, host mediation, limites e grants revogáveis comprovados. Faltam SDK/manifestos executáveis e testes de isolamento. |
| EXP-19 Analytics | Parcial | Janelas de Analytics seguem dias civis no fuso IANA do perfil, inclusive limites DST; exportação local JSON/CSV/Markdown inclui metadados de período, amostra, fuso e algoritmo. Permanecem fonte observável para tempo ativo, QA de export/fuso e atividade real. Não inferir compreensão de eventos ausentes ou taxa de acerto não registrada. |
| EXP-20 Backup/portabilidade | Parcial | Backup de arquivos externos, Portable Mode, política de retenção e modo offline global; testes de interrupção/recuperação e QA instalado. O `.kbbackup` atual contém SQLite, não ROMs/saves/mídia/cache/modelos. |
| EXP-20A Transferência/mobile | Parcial | Merge causal SRS no desktop e importação de histórico mobile ainda não existem; transferências manuais entre companions mobile fazem merge linear idempotente e recusam ramos concorrentes. Pareamento/transporte com autenticação e revogação permanece bloqueado até protocolo seguro; QA em dispositivo/HTTPS/offline/acessibilidade exige ambiente físico/host. |
| EXP-21 Fontes de conteúdo | Parcial | API de domínio comum `ContentSource`/`ContentCapture`, proveniência e integração explícita de evidência; definir lifecycle de imagem sem persistir arquivos originais implicitamente. |
| EXP-21A Leitura paginada | Parcial | QA real de WebView/CSP/workers, PDF/EPUB/CBZ japoneses, OCR, áudio, cartões, acessibilidade e instalação. Arquivos de origem continuam voláteis; tradução do leitor é local e opt-in. |
| EXP-21B SNES | Bloqueada | Revisão de licença/distribuição do core, ABI/build Windows e fixture homebrew autorizada. Não há suporte anunciado. |
| EXP-21C Nintendo DS | Bloqueada | Revisão de licença, firmware autorizado, ABI Windows, fixture/dispositivo homebrew, duas telas e toque. Não há suporte anunciado. |
| EXP-22 Qualidade/CI | Parcial | Actions `47694056053` passou build/testes, pacote NSIS e instalação/startup smoke isolados para schema v29; Actions `47695580785` passou o commit do importador EXP-14. Upgrade sobre instalação existente, QA desktop/físico/acessibilidade e benchmark pareado continuam pendentes. |
| EXP-23 Release | Bloqueada | Dependente dos gates EXP-22, upgrade, assinatura, revisão legal, QA físico e aceitação. Não há pacote publicado, tag ou release. |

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

O pedido de pausa que constava no registro de 2026-12-04 foi substituído pelo pedido do usuário para auditar a documentação e implementar as pendências. Na retomada, confira branch, status e commits; este documento é um resumo e os relatórios por fase, a matriz de aceite e os gates de ambiente são a evidência detalhada. QA físico/manual, revisão legal e assinatura não podem ser considerados fechados por testes automatizados.

## Publicação desta leva

Em 2026-12-04, os commits `646c763`, `3981743` e `1000270` e os commits finais de documentação foram enviados para `origin/main`; o primeiro push avançou `main` de `48e1d98` para `1000270`. O workspace ficou limpo após a publicação final. O usuário pediu para pausar as atualizações e melhorias depois desta leva; não retome desenvolvimento sem nova solicitação.
