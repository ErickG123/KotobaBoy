# KB-EXP-16 — Developer Studio e inspeção técnica

**Status: PARCIAL** — Developer Studio local, desligado por padrão, apresenta diagnósticos reais de runtime/áudio/OCR e declara as ferramentas não disponíveis.

## Inventário e limites

- `emulator_status` já informa suporte a GB/GBC/GBA e define `memoryDomains: unavailable`. O adapter mGBA não expõe uma API de leitura de memória em domínio verificado nem snapshots de tile/sprite/paleta.
- O runtime já fornece `audio_diagnostics`; o OCR informa configuração por `ocr_status`. Não existe profiler confiável de CPU/RSS, captura de forma de onda, tracing IPC redigido ou corpus rotulado para CER.
- A tela amostra esses comandos somente depois do opt-in, no máximo uma vez por segundo, conserva no máximo 60 amostras em memória e interrompe o timer ao desligar/navegar. Não envia payload IPC à interface.
- O export JSON é schema versionado e redige nome de dispositivo, erro detalhado, hash/identidade da ROM, nome/caminho do dicionário e estado modificado.

## Requisitos e evidências

| Requisito | Implementação | Evidência |
|---|---|---|
| Modo avançado opt-in | Rota lazy `/developer-studio`, checkbox inicia desligado, timer limpo ao sair | código da página; compilação Angular; ciclo `OnDestroy` |
| Capability por runtime | Mostra estado, console suportado, save states e memória conforme `emulator_status` | API Tauri já expõe `EmulatorCapabilities`; UI informa memory domains indisponíveis |
| Áudio/OCR real | Contadores de callback, produção, descarte, underrun, fila e estado do stream; estado de configuração OCR | APIs `audio_diagnostics` e `ocr_status`; sem medição fictícia de waveform/CER |
| Amostragem limitada | intervalo de 1 s, evita chamadas sobrepostas, buffer local com 60 itens | implementação em `developer-studio.page.ts` |
| Diagnóstico redigido | JSON omite dados pessoais/dispositivo e texto de erro; export acionado por botão | `developer-studio.service.spec.ts` verifica strings privadas ausentes |
| Ferramentas ainda sem API | Memory, tiles, sprites, palette, hooks, frame pixel, CPU/RSS, IPC e CER descritos como indisponíveis | estados declarados na tela, sem scaffolds de operações falsas |
| Regressões | `npm run check` passou: arquitetura, lint/format, Angular 53/53, Rust fmt/Clippy e workspace Rust 79 passou/3 integrações live opcionais ignoradas | comando completo passou |
| Release local | `npm run build` passou Angular production + Tauri Release locked | build local Windows x64 concluído |

## Pendências e QA

- Inspector de áudio não desenha waveform nem aceita entrada de microfone; só mostra contadores nativos.
- Não há profiler de processo, análise de frame/pixel, ferramenta de memória, edição de character table, benchmark CER ou trace IPC. Implementá-los requer APIs seguras do core, fixtures e política de desempenho/redação.
- Não foi medida variação de FPS com o painel aberto/fechado, nem realizado QA visual ou teste em hardware/console adicional. A tela de inspeção é desligada até o usuário habilitá-la.
- QA final: ligar/desligar e navegar para fora; verificar que nenhuma amostra nova surge depois; revisar dispositivo/underruns/fila em jogo homebrew, exportar e inspecionar JSON sem nome de dispositivo, erro, ROM ou texto; validar acessibilidade e layout. Áudio físico não precisa estar audível para ler os contadores, mas audibilidade continua no checklist final do runtime.

## Rollback

Não houve migração nem dependência nova. Remova a rota, navegação e `features/developer-studio`; os comandos nativos já existiam. O único novo contrato de backend é o sampler de métricas pelo frontend usando comandos existentes.

## Revalidação na retomada — 2026-12-03

`npm run check` passou após schema v24 (182 TypeScript, arquitetura 9/9, Angular 164/164 e workspace Rust) e `npm run build` passou (Angular production e Tauri Release locked). O Developer Studio continua opt-in, limitado a uma amostra por segundo/60 itens e export redigido; capacidades sem API nativa permanecem indisponíveis, sem simulação. A auditoria não alterou código nesta fase.

EXP-16 permanece **PARCIAL** até existirem APIs de inspeção seguras e verificadas no adapter mGBA, fixtures autorizadas para renderização e QA de desempenho/layout.
