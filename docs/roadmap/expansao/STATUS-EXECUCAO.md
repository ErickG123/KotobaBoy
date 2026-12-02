# Execucao da expansao KotobaBoy 2.0

Atualizado em 2026-12-02. O escopo completo e os prompts ficam neste diretorio; resultados tecnicos estao no [relatorio EXP-00](../../development/reports/KB-EXP-00-runtime-stabilization.md).

## Gate atual

| Fase | Status | Evidencia / pendencia |
|---|---|---|
| EXP-00 — runtime | PARCIAL | mGBA gera PCM nao silencioso; teste com Manga OCR real confirmou frames, comandos de input e PCM enquanto a inferencia rodava. Configuracoes agora mostra contadores reais PCM/IPC e limites da fila. Desktop/Web Audio, audibilidade fisica, controles de audio e medidas comparativas de desempenho ainda nao foram validados. |
| EXP-01..EXP-23 e complementares EXP-01A, EXP-12A, EXP-20A, EXP-21A, EXP-21B, EXP-21C | NAO INICIADAS; aguardam EXP-00 | Os prompts foram preservados. Requisitos ainda nao auditados nao significam ausencia nem aceite das capacidades existentes. Siga a ordem e os gates especificados no pacote. |

## Validacoes recentes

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

## Organizacao documental

O material de entrada foi organizado em `docs/roadmap/expansao/`: indice, regras, retomada, modelo de relatorio, matrizes Markdown/CSV e prompts. O README da raiz aponta para o indice. Os documentos e prompts originais foram preservados no repositorio sob `docs/`.
