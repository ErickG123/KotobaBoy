# ADV-18 — Quality Center

**Prompt de implementação para Codex — executar no repositório KotobaBoy.**

## 1. Objetivo e contexto

Gerar painel interno e relatórios consolidados automaticamente a partir de evidências reais, separados do aplicativo de produção.

Origem e escopo relacionado: CON-00/01/18; EXP-22.

Leia integralmente [REGRAS-GLOBAIS.md](../REGRAS-GLOBAIS.md) antes de alterar arquivos. Este prompt complementa as fases anteriores; faça auditoria real e implemente somente lacunas. Não trate caminhos, contratos ou comandos sugeridos como existentes sem verificação.

## 2. Dependências e preparação

[ADV-00 — Project Audit V3](ADV-00-project-audit-v3.md); [ADV-05 — Game Scenario Runner V2 e Session Replay](ADV-05-game-scenario-runner-v2.md); [ADV-17 — Observability e Structured Logging](ADV-17-observability.md)

Verifique evidências das dependências e seus contratos reais. Uma fase parcial não bloqueia requisitos independentes; documente quais capacidades estão indisponíveis e não crie substitutos fictícios. Antes de editar, registre git status, regras aplicáveis, versões e baseline dos testes impactados. Defina os limites e os critérios de sucesso mensuráveis na especificação SDD.

## 3. Requisitos funcionais e técnicos

### ADV-18-R01

Reutilize status.json, matriz EXP/CON/ADV, qa.ps1, JUnit, Playwright, Cargo/Pytest, benchmarks, resultados de lint e relatórios de licenças. Inventarie formatos, versões e campos disponíveis.

### ADV-18-R02

Implemente ingestão robusta com validação, revisão/diff, ambiente, timestamp, runId, suíte e origem; diferencie PASS/FAIL/SKIP/FLAKY/NOT_RUN/STALE. Não some testes sobrepostos (a11y já dentro de web) como cobertura única.

### ADV-18-R03

Implemente dashboard HTML estático local ou ferramenta existente com filtros por fase, requisito, estado, risco, regressão, ambiente e tipo de evidência; drill-down para artefatos relativos, tendência de métricas e gates.

### ADV-18-R04

Separe cobertura de código, requisitos, testes nativos, hardware, corpus, revisão legal/humana e release gates. VERIFIED requer evidência compatível, atual e válida; nenhuma aprovação automática de manual/hardware/legal.

### ADV-18-R05

Crie validadores de matriz, links, dependências, resultados faltantes, hashes de artefatos e consistência de versões; saída machine-readable, exit code não zero para gate obrigatório falho, status parcial claro para indisponíveis.

### ADV-18-R06

Gere relatório offline reproduzível, sem caminhos pessoais/secrets/ROMs/capturas comerciais, sem dependências CDN, scripts importados ou HTML não sanitizado. Integre ao CI apenas artefatos públicos autorizados.

## 4. Arquitetura, contratos e dados

QaRun, EvidenceRef, GateRule, GateEvaluation, PhaseStatus, MetricSeries; fonte de verdade central com adapters de formatos. Regras versionadas e avaliação determinística; histórico append-only ou snapshots identificados. CLI sugerida `qa:report` ou `qa.ps1 -Suite Report` somente se implementada. Painel deve indicar freshness e revisão de origem; não contém comandos de teste privilegiados de produção.

Mapeie o fluxo de entrada → validação → execução → resultado → persistência/UI e as fronteiras de erro. Defina tipos, estados, invariantes, versionamento, ownership, limites e política de recuperação antes de implementar. Adapte a estrutura à arquitetura real; não introduza classes/crates/diretórios vazios. Quando houver evolução de schema, inclua migration incremental, teste de upgrade, integridade e rollback compatível. Quando houver UI, mantenha HTML/SCSS externos, interfaces em `.model.ts`, ícones existentes, acessibilidade, i18n conforme projeto e estados carregando/vazio/erro/indisponível reais.

## 5. Plano incremental de execução

1. Auditar a implementação e criar a matriz dos requisitos ADV-18-Rxx com referências ao código, testes e fases de origem. Registrar baseline e decisões pendentes.
2. Definir contratos, invariantes e testes de unidade/integração; implementar a menor mudança coerente primeiro. Preservar dados e compatibilidade.
3. Implementar integrações e interface/CLI aplicáveis, incluindo estados de falha, cancelamento, isolamento e persistência. Usar infraestrutura existente.
4. Executar casos de teste específicos abaixo, corrigir regressões e coletar evidências; separar mocks, integração real, QA manual e dados não disponíveis.
5. Atualizar documentação, matriz central, ADRs e instruções dos agentes se necessário. Encerrar com relatório de checkpoint antes da próxima fase.

## 6. Casos de teste e evidências obrigatórias

- **ADV-18-T01:** JUnit com skipped/flaky/fail, relatório faltante/corrompido, totais sobrepostos, run antigo, revision mismatch.
- **ADV-18-T02:** Gate manual sem evidência não passa; dependência circular, ID duplicado, link quebrado e secret sanitizado.
- **ADV-18-T03:** Comparação de benchmark incompatível bloqueada; baseline ausente mostrado explicitamente.
- **ADV-18-T04:** Teste do gerador e Playwright local do relatório, sem acesso à rede, validação de exit codes.

Para cada caso registre pré-condição, dados/fixture, passos, resultado esperado, resultado real, ambiente, versão e referência de evidência. Adicione casos de regressão para bugs encontrados. Não contabilize skips como passes. Execute quality gates globais proporcionais ao impacto, usando comandos efetivamente existentes.

## 7. Critérios de aceite

- [ ] Painel gerado a partir de resultados efetivos, rastreabilidade por requisito e gate.
- [ ] Não duplica contagens ou aprova pendências sem prova; conteúdo seguro e separado de produção.
- [ ] Cada requisito Rxx possui teste/evidência ou bloqueio explícito; nenhuma duplicação de funcionalidades existentes.
- [ ] Arquitetura, segurança, desempenho e dados do usuário preservados.
- [ ] Testes impactados executados e resultados registrados, documentação e matriz atualizadas.

## 8. Entregáveis

- Especificação `docs/advanced/specifications/ADV-18.md` (ou localização equivalente já adotada).
- Relatório `docs/advanced/reports/ADV-18.md` seguindo [MODELO-RELATORIO.md](../MODELO-RELATORIO.md).
- Código, testes e fixtures necessários, evidências locais e atualização da matriz central, sem duplicar documentos de EXP/CON.
- ADR quando houver mudança de arquitetura, dependência crítica, formato persistido, licença ou segurança; pendências manuais e externas com procedimento de validação.

## 9. Instrução final

Execute efetivamente ADV-18, não entregue apenas análise. Preserve alterações locais, não realize commits/push/publicação, não simule evidências e não avance automaticamente para outra fase. Classifique o resultado como CONCLUÍDO, PARCIAL ou BLOQUEADO e apresente os requisitos atendidos, testes, limitações e próxima ação.
