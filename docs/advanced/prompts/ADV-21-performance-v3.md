# ADV-21 — Performance V3 e profiling

**Prompt de implementação para Codex — executar no repositório KotobaBoy.**

## 1. Objetivo e contexto

Medir e otimizar os caminhos críticos com benchmarks pareados, corrigindo regressões reais, inclusive gravação A/V quando pendente.

Origem e escopo relacionado: EXP-00/01/01A/10/16/22; CON-02/03/09/11/18.

Leia integralmente [REGRAS-GLOBAIS.md](../REGRAS-GLOBAIS.md) antes de alterar arquivos. Este prompt complementa as fases anteriores; faça auditoria real e implemente somente lacunas. Não trate caminhos, contratos ou comandos sugeridos como existentes sem verificação.

## 2. Dependências e preparação

[ADV-00 — Project Audit V3](ADV-00-project-audit-v3.md); [ADV-02 — Hybrid Extraction Engine V2](ADV-02-hybrid-extraction-engine-v2.md); [ADV-05 — Game Scenario Runner V2 e Session Replay](ADV-05-game-scenario-runner-v2.md); [ADV-10 — AI Model Lab](ADV-10-ai-model-lab.md); [ADV-14 — Workspace Manager e múltiplas janelas](ADV-14-workspace-manager.md); [ADV-15 — Background Task Center e Notification Center](ADV-15-background-task-center.md); [ADV-17 — Observability e Structured Logging](ADV-17-observability.md); [ADV-20 — Architecture Review V3](ADV-20-architecture-review-v3.md)

Verifique evidências das dependências e seus contratos reais. Uma fase parcial não bloqueia requisitos independentes; documente quais capacidades estão indisponíveis e não crie substitutos fictícios. Antes de editar, registre git status, regras aplicáveis, versões e baseline dos testes impactados. Defina os limites e os critérios de sucesso mensuráveis na especificação SDD.

## 3. Requisitos funcionais e técnicos

### ADV-21-R01

Defina cenários e orçamento de regressão antes da execução: emulação isolada, OCR manual/auto, NLP/tradução, overlay, múltiplas janelas, IA local, logging, gravação e sessão prolongada. Use homebrew e FireRed opt-in, mesmos checkpoints/inputs, warm-up, múltiplas repetições e duração explícita.

### ADV-21-R02

Colete FPS relativo à frequência nominal, frame time p50/p95/p99, frames descartados, latência de input, CPU/RSS por processo e total, alocações/cópias quando mensuráveis, PCM frames/samples, underruns/overruns, OCR cold/warm, latência NLP/IA e fila. Diferencie renderização desktop de headless; não compare ambientes incompatíveis.

### ADV-21-R03

Faça profiling de locks, FFI, cópias, serialização/IPC, canvas, change detection, queries SQLite/índices, worker Python/threads e buffers. Priorize gargalos medidos; preserve invariantes e segurança de memória. Não faça busy waiting, caches/filas ilimitados ou aumento indiscriminado de timeouts.

### ADV-21-R04

Conclua gravação A/V se CON-03 ainda parcial: tap PCM do jogo fora de callback bloqueante, timestamp monotônico/timebase, encoder/muxer licenciado e ADR, WebM quando viável, filas limitadas e finalização/rollback em troca de ROM. Não capture áudio geral do sistema. Valide streams, duração, drift e decodificação com fixture determinística e ferramenta de inspeção autorizada.

### ADV-21-R05

Revise áudio audível (loopback restrito ao app quando viável ou confirmação manual), desconexão, pause/reset/load e mute. Valide OCR real durante partida e frames/inputs/consumo de áudio durante inferência, não apenas antes/depois.

### ADV-21-R06

Otimize CI: cache compatível com lock/toolchain, reutilização segura de build nativo, jobs web independentes, downloads pesados opcionais. Meça tempos e falhas; não reduza cobertura para acelerar pipeline.

## 4. Arquitetura, contratos e dados

BenchmarkScenario, MetricDefinition com unidade, BenchmarkRun, PairedComparison { baselineId, candidateId, environmentMatch, delta, budget, result }. Reuse QA runner e observabilidade. Arquivos machine-readable e relatório com distribuição, variabilidade e amostra. Baseline histórico indisponível deve ser rotulado; comparação prospectiva é válida apenas com condições equivalentes. A/V grava samples do core, define pre/post volume, trata backpressure e finaliza container em worker dedicado. Otimizações com teste isolado antes de integrar.

Mapeie o fluxo de entrada → validação → execução → resultado → persistência/UI e as fronteiras de erro. Defina tipos, estados, invariantes, versionamento, ownership, limites e política de recuperação antes de implementar. Adapte a estrutura à arquitetura real; não introduza classes/crates/diretórios vazios. Quando houver evolução de schema, inclua migration incremental, teste de upgrade, integridade e rollback compatível. Quando houver UI, mantenha HTML/SCSS externos, interfaces em `.model.ts`, ícones existentes, acessibilidade, i18n conforme projeto e estados carregando/vazio/erro/indisponível reais.

## 5. Plano incremental de execução

1. Auditar a implementação e criar a matriz dos requisitos ADV-21-Rxx com referências ao código, testes e fases de origem. Registrar baseline e decisões pendentes.
2. Definir contratos, invariantes e testes de unidade/integração; implementar a menor mudança coerente primeiro. Preservar dados e compatibilidade.
3. Implementar integrações e interface/CLI aplicáveis, incluindo estados de falha, cancelamento, isolamento e persistência. Usar infraestrutura existente.
4. Executar casos de teste específicos abaixo, corrigir regressões e coletar evidências; separar mocks, integração real, QA manual e dados não disponíveis.
5. Atualizar documentação, matriz central, ADRs e instruções dos agentes se necessário. Encerrar com relatório de checkpoint antes da próxima fase.

## 6. Casos de teste e evidências obrigatórias

- **ADV-21-T01:** Benchmark em fixtures determinísticas antes/depois; OCR real concorrente, renderização sob carga e sessão prolongada com memória/filas limitadas.
- **ADV-21-T02:** Teste CPU/RSS e timings com logging off/on; áudio frames vs samples corretos, buffer, mute e reset.
- **ADV-21-T03:** A/V fixture com evento visual/sonoro conhecido, análise de streams/drift, interrupção e troca de ROM; QA reprodução manual separado.
- **ADV-21-T04:** Comparação inválida rejeitada pelo relatório; CI local e execução remota somente autorizada.
- **ADV-21-T05:** Regressão funcional de todos os caminhos otimizados, sem desabilitar testes.

Para cada caso registre pré-condição, dados/fixture, passos, resultado esperado, resultado real, ambiente, versão e referência de evidência. Adicione casos de regressão para bugs encontrados. Não contabilize skips como passes. Execute quality gates globais proporcionais ao impacto, usando comandos efetivamente existentes.

## 7. Critérios de aceite

- [ ] Benchmark pareado reproduzível ou BASELINE_UNAVAILABLE documentado; limites justificados e resultados reais.
- [ ] Otimizações não sacrificam estabilidade; gravação A/V concluída ou bloqueio de licença/encoder explicitado; áudio audível não inferido de PCM.
- [ ] Cada requisito Rxx possui teste/evidência ou bloqueio explícito; nenhuma duplicação de funcionalidades existentes.
- [ ] Arquitetura, segurança, desempenho e dados do usuário preservados.
- [ ] Testes impactados executados e resultados registrados, documentação e matriz atualizadas.

## 8. Entregáveis

- Especificação `docs/advanced/specifications/ADV-21.md` (ou localização equivalente já adotada).
- Relatório `docs/advanced/reports/ADV-21.md` seguindo [MODELO-RELATORIO.md](../MODELO-RELATORIO.md).
- Código, testes e fixtures necessários, evidências locais e atualização da matriz central, sem duplicar documentos de EXP/CON.
- ADR quando houver mudança de arquitetura, dependência crítica, formato persistido, licença ou segurança; pendências manuais e externas com procedimento de validação.

## 9. Instrução final

Execute efetivamente ADV-21, não entregue apenas análise. Preserve alterações locais, não realize commits/push/publicação, não simule evidências e não avance automaticamente para outra fase. Classifique o resultado como CONCLUÍDO, PARCIAL ou BLOQUEADO e apresente os requisitos atendidos, testes, limitações e próxima ação.
