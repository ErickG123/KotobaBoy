# KB-EXP-02 — Detecção de diálogo

**Status: PARCIAL** · Atualizado em 2026-12-02

## Implementado

- Serviço local por hash de ROM com região normalizada, limite de 4 amostras por segundo, janela de estabilidade configurável de 3 a 6 amostras, estados manual/observando/mudando/candidato e deduplicação por hash de frame dentro da sessão.
- O serviço amostra pixels do canvas em grade pequena, rejeita regiões sem contraste, reseta ao trocar geração da sessão e oferece ignorar candidato ou recapturar OCR. A captura detectada usa o worker OCR existente, sem mover processamento para o loop do mGBA.
- O perfil continua opt-in e exige uma região selecionada. O modo manual continua disponível.

## Evidência

- `npm run check`: passou; testes de estabilidade, contraste, duplicação, nova sessão e bounds incluídos nos 34 testes Angular.
- A suíte Rust continua passando, incluindo a fila single-flight e cancelamento do worker. Nenhum benchmark/corpus de sequências foi executado nesta implementação.

## Limites e próximos passos

- O detector por contraste/estabilidade é uma heurística inicial: não foi avaliado em corpus rotulado; precisão, recall, falsos positivos, perdas e latência não foram medidos. Pode detectar qualquer região visual estática com contraste, não apenas caixa de diálogo.
- Não há pausa de cooldown configurável, máscaras, contadores de coalescência, thumbnail imutável ligado à ocorrência nem teste visual com animações, rolagem, menus e digitação gradual. Requer calibração por jogo e QA manual.
- O gate geral EXP-00 segue parcial; nenhuma aprovação de responsividade visual ou áudio é inferida dos testes unitários.

## Instrumentação de sessão (2026-12-03)

A detecção agora expõe contadores por sessão de candidatos emitidos, candidatos ignorados manualmente (proxy de revisão de falso positivo, não métrica de precisão) e amostras adiadas enquanto OCR/persistência está ocupado. Cada candidato registra o tempo decorrido desde o início do trecho estável; a UI mostra a última latência e os contadores. Os dados são voláteis e reiniciam em nova sessão/parada; nenhuma telemetria é persistida ou enviada.

Evidência automatizada: teste verifica latência de 500 ms em sequência sintética amostrada a 250 ms, contadores de candidato/ignorado/amostra adiada e reset ao trocar sessão. `npm run check` passou: arquitetura 172 TypeScript/9 regras, lint/formato, Angular 147/147, Clippy e 114 testes Rust; 3 integrações live OCR/Ollama ignoradas. `npm run build` passou Angular production e Tauri Release locked. O build avisou SCSS de 11,16 KiB frente ao budget de 8 KiB. Este teste sintético não representa precisão/recall, perda real de diálogo nem latência ponta a ponta de captura e OCR. Amostras adiadas não identificam se uma ocorrência específica foi perdida ou recuperada.

EXP-02 continua PARCIAL até haver corpus rotulado independente para avaliação, métricas de precisão/recall/falsos positivos/latência ponta a ponta, calibração por jogo e QA visual de escrita gradual, cursor, scroll, menus e animações.
