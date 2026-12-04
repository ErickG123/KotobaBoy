# KB-EXP-11 — Áudio japonês para estudo

**Status:** PARCIAL
**Data:** 2026-12-03

## Inventário e implementação

O emulador já possuía saída nativa de áudio do jogo. Não havia provider de fala japonesa nem mixer de ducking para estudo. A fase acrescenta um adapter Web Speech que só expõe vozes japonesas reportadas como locais pelo WebView. Nenhum áudio/texto é enviado a serviço remoto. A disponibilidade e qualidade dependem das vozes instaladas no Windows/WebView.

- O painel de estudo permite falar a palavra selecionada ou a frase, escolher leitura em kana quando a análise não resolve a leitura, ajustar velocidade, repetição (1–3) e volume.
- Há um desafio de escuta com texto livre, reprodução e revelação opcional, mais gravação de shadowing explicitamente consentida, limitada a 60 segundos e mantida temporariamente na memória da sessão. Não há reconhecimento ou nota automática de pronúncia.
- O áudio do jogo pode ser reduzido durante a fala por uma transição gradual. O volume salvo pelo usuário permanece intacto; pausa, troca/reset de ROM, nova captura OCR e encerramento cancelam fala pendente e restauram o ganho efetivo.
- Preferências de mixer ficam em `localStorage`; nenhuma gravação é persistida ou enviada. A URL temporária do áudio é revogada ao sair do componente.

## Requisito → implementação → evidência

| Requisito | Implementação | Evidência |
|---|---|---|
| TTS local de palavra/frase, velocidade e replay | `JapaneseTtsService` com filtro `localService` e idioma japonês, limite de tamanho e repetição | testes utilitários, lint, build; disponibilidade de voz real depende do WebView |
| Leitura ambígua | campo de leitura em kana validado antes de reproduzir | `japanese-audio.util.spec.ts` |
| Listening challenge | texto personalizado, reproduzir, tentar recordar e revelar | compilação Angular; QA de interação fica para o usuário |
| Shadowing opcional | consentimento explícito antes de abrir microfone; MediaRecorder local e limite de 60 s | revisão do fluxo e build; não houve teste físico de microfone |
| Ducking do jogo | ganho aplicado em runtime com fade; volume de preferência preservado | teste puro de cálculo e revisão do ciclo de cancelamento/restauração |
| Export/cache de áudio | Não implementado: SpeechSynthesis não entrega o waveform gerado para export/cache comum | requisito pendente; não declarar concluído |

## Validação executada

- `npm run check`: passou. Incluiu doctor, verificações de arquitetura (83 arquivos TypeScript), testes arquiteturais (9/9), Prettier, ESLint, testes Angular (46/46), rustfmt, Clippy com `-D warnings` e testes do workspace Rust (74 passaram; 3 integrações opcionais ignoradas por dependerem de serviços/modelos locais).
- `npm run build`: passou com bundle Angular de produção e Tauri Release locked.
- O build reporta aviso de orçamento: `emulator.page.scss` 10,72 KiB para limite de 8 KiB. Não bloqueia o build.
- A saída do PC pode ficar mutada durante essas verificações automatizadas; só a confirmação humana de audibilidade/qualidade exige saída desmutada.
- Não foi confirmada voz japonesa instalada, reprodução audível, microfone físico, ducking durante jogo real ou cancelamento por troca de dispositivo. Nenhuma integração live ou CI remoto foi alegada.

## Limitações e recuperação

Não há cache de waveform, export de arquivo TTS, mídia de flashcard, reconhecimento de fala, avaliação de pronúncia ou fallback offline fornecido pelo aplicativo. O browser pode não anunciar voz japonesa local mesmo que o Windows tenha pacotes de fala. Quando não houver voz elegível, a UI deve indicar indisponibilidade e manter o restante do estudo funcional. A gravação de shadowing é volátil e termina junto com o painel; o microfone pode ser negado sem afetar TTS.

Rollback: remover `japanese-tts.service.ts`, modelo/utilitários de áudio, controles do painel e bindings de mixer na página. As preferências persistidas podem ser apagadas da chave `kotobaboy.japanese-audio.mixer.v1`; não houve migration SQLite.

## Decisão

**PARCIAL.** TTS local filtrado, controles de repetição/velocidade/volume, listening challenge, shadowing opcional e ducking foram integrados. Export/cache e validação com voz/dispositivo real permanecem pendentes.

## Revalidação — 2026-12-03

- Protegido o estado do provider contra callbacks `onend`/`onerror` atrasados após cancelamento ou início de fala nova, com identidade de geração por utterance. O cancelamento invalida a geração antes de chamar a API do sistema, inclusive para callback síncrono.
- Limite explícito de repetição continua em 3; atraso agora normaliza valores não finitos e fica limitado a 0–2.000 ms. Preferências JSON são aceitas apenas como objeto simples.
- Novos testes do provider cobrem fala local japonesa, taxa/volume, callback antigo, repetição máxima; utilitário cobre limites de atraso. Testes direcionados passaram 8/8.
- `npm run check` passou: doctor, arquitetura (130 arquivos TypeScript), arquitetura 9/9, Prettier, ESLint, Angular 67/67, rustfmt, Clippy e workspace Rust 89 passaram; três integrações live opcionais foram ignoradas por dependerem de Manga OCR/Python e servidor/modelo Ollama locais.
- `npm run build` passou para Angular production e Tauri Release locked. Aviso não bloqueante atual: `emulator.page.scss` 10,90 KiB para orçamento de 8 KiB.
- Áudio mutado não altera os resultados automatizados. Permanecem para QA do usuário: voz japonesa instalada e audível, volume/repetição na UI, desafio de escuta, concessão/negação do microfone, replay do shadowing, ducking e restauração do volume do jogo. Não houve teste físico nesta revalidação.
- Sem evidência de CI remoto nesta revisão. Não há export/cache de waveform: `SpeechSynthesis` não expõe o PCM produzido por fala para esse fluxo.

**Decisão:** permanece **PARCIAL** até QA físico de voz/dispositivo/microfone e requisitos não implementados explicitamente acima.


## Auditoria de retomada — 2026-12-03

O código atual confirma os limites descritos acima: `JapaneseTtsService` filtra `ja*` e `localService`, cancela falas anteriores por geração, limita texto/repetição/intervalo e mantém mixer local. Ducking altera apenas o ganho efetivo do áudio nativo com transição e restauração; shadowing usa consentimento, gravação em memória da sessão e revoga URL ao encerrar. Não foi introduzido outro backend: `SpeechSynthesis` não expõe o waveform gerado, então export/cache reutilizável exige selecionar e revisar um motor que forneça samples, sua licença/distribuição e disponibilidade Windows. Nenhum motor novo foi escolhido nesta retomada.

- `npm run check`: PASS (180 TypeScript, arquitetura 9/9, lint/format, Angular 162/162, Rust fmt/Clippy/workspace tests). Dois testes live Ollama foram ignorados por dependerem de servidor/modelo local; testes com mocks de Web Speech não comprovam som audível.
- `npm run build`: PASS, Angular production e Tauri desktop Release locked. Aviso SCSS do emulador: 11,63 KiB/8 KiB. `target/third-party-resources` existe nesta máquina.
- QA físico de voz japonesa, saída desmutada, microfone concedido/negado, ducking com jogo e restauração continuam pendentes para a rodada manual final. Fase PARCIAL.
