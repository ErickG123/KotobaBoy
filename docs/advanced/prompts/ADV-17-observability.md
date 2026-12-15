# ADV-17 — Observability e Structured Logging

**Prompt de implementação para Codex — executar no repositório KotobaBoy.**

## 1. Objetivo e contexto

Criar logs e rastreamento locais correlacionados entre Angular, Tauri, Rust, mGBA e Python com baixo overhead.

Origem e escopo relacionado: EXP-00/16/19; CON-02/11/18.

Leia integralmente [REGRAS-GLOBAIS.md](../REGRAS-GLOBAIS.md) antes de alterar arquivos. Este prompt complementa as fases anteriores; faça auditoria real e implemente somente lacunas. Não trate caminhos, contratos ou comandos sugeridos como existentes sem verificação.

## 2. Dependências e preparação

[ADV-00 — Project Audit V3](ADV-00-project-audit-v3.md); [ADV-15 — Background Task Center e Notification Center](ADV-15-background-task-center.md)

Verifique evidências das dependências e seus contratos reais. Uma fase parcial não bloqueia requisitos independentes; documente quais capacidades estão indisponíveis e não crie substitutos fictícios. Antes de editar, registre git status, regras aplicáveis, versões e baseline dos testes impactados. Defina os limites e os critérios de sucesso mensuráveis na especificação SDD.

## 3. Requisitos funcionais e técnicos

### ADV-17-R01

Inventarie loggers, stderr/stdout, métricas e traces. Reutilize tracing ou infraestrutura atual; defina schema, níveis, timestamps UTC e monotônico para durações, componentes, IDs de sessão/job/request e códigos de erro.

### ADV-17-R02

Propague correlation ID por IPC e worker, sem alterar contratos silenciosamente; diferencie logs técnicos, eventos de domínio e métricas. Preserve protocolo NDJSON sem logs misturados ao stdout.

### ADV-17-R03

Implemente sinks locais com rotação por tamanho/tempo, retenção, limites, filtro dinâmico seguro, redaction de paths, credenciais, texto japonês/capturas e dados pessoais. Logs de conteúdo detalhado opt-in explícito e temporário.

### ADV-17-R04

Implemente IPC Trace e profiler CPU/RSS no Developer Studio com agregação, sampling e limite de frequência; não registre PCM/frame completos. Callback de áudio/loop não fazem I/O/logging bloqueante; contadores atômicos ou buffers adequados.

### ADV-17-R05

Crie visualizador com busca, filtros, paginação, níveis, detalhe de erro e correlation timeline; export diagnóstico com preview de conteúdo, anonimização, manifesto e política local, sem upload automático.

### ADV-17-R06

Integre Task Center e Quality Center; capture crash/panic/worker exit sem prometer recovery. Falha de logger não derruba runtime; não esconda erros críticos.

## 4. Arquitetura, contratos e dados

LogEvent { timestamp, level, component, eventCode, correlationId, scope?, fields }, MetricSample, TraceSpan, DiagnosticBundleManifest. Campos allowlist e redaction central; sink assíncrono limitado com contador de drops. Use monotonic elapsed para latência. IPC trace habilitado por configuração local temporária; release sem CDP. Persistência de logs separada do banco de estudo.

Mapeie o fluxo de entrada → validação → execução → resultado → persistência/UI e as fronteiras de erro. Defina tipos, estados, invariantes, versionamento, ownership, limites e política de recuperação antes de implementar. Adapte a estrutura à arquitetura real; não introduza classes/crates/diretórios vazios. Quando houver evolução de schema, inclua migration incremental, teste de upgrade, integridade e rollback compatível. Quando houver UI, mantenha HTML/SCSS externos, interfaces em `.model.ts`, ícones existentes, acessibilidade, i18n conforme projeto e estados carregando/vazio/erro/indisponível reais.

## 5. Plano incremental de execução

1. Auditar a implementação e criar a matriz dos requisitos ADV-17-Rxx com referências ao código, testes e fases de origem. Registrar baseline e decisões pendentes.
2. Definir contratos, invariantes e testes de unidade/integração; implementar a menor mudança coerente primeiro. Preservar dados e compatibilidade.
3. Implementar integrações e interface/CLI aplicáveis, incluindo estados de falha, cancelamento, isolamento e persistência. Usar infraestrutura existente.
4. Executar casos de teste específicos abaixo, corrigir regressões e coletar evidências; separar mocks, integração real, QA manual e dados não disponíveis.
5. Atualizar documentação, matriz central, ADRs e instruções dos agentes se necessário. Encerrar com relatório de checkpoint antes da próxima fase.

## 6. Casos de teste e evidências obrigatórias

- **ADV-17-T01:** Redaction de tokens, caminhos e textos; rotação, retenção, disco cheio, concorrência, logs excessivos e contador de drops.
- **ADV-17-T02:** Correlation Angular→Rust→Python; job cancelado, worker crash, erros de IPC e eventos fora de ordem.
- **ADV-17-T03:** Benchmark logging desligado/normal/diagnóstico, FPS/frame time/CPU/RSS e callback audio sem I/O.
- **ADV-17-T04:** Playwright filtros/export/preview e teste de pacote sem dados sensíveis.

Para cada caso registre pré-condição, dados/fixture, passos, resultado esperado, resultado real, ambiente, versão e referência de evidência. Adicione casos de regressão para bugs encontrados. Não contabilize skips como passes. Execute quality gates globais proporcionais ao impacto, usando comandos efetivamente existentes.

## 7. Critérios de aceite

- [ ] Rastreamento reproduzível de um fluxo real com IDs; export seguro e local.
- [ ] Overhead medido e limitado; sem dados sensíveis ou logs bloqueantes em caminhos críticos.
- [ ] Cada requisito Rxx possui teste/evidência ou bloqueio explícito; nenhuma duplicação de funcionalidades existentes.
- [ ] Arquitetura, segurança, desempenho e dados do usuário preservados.
- [ ] Testes impactados executados e resultados registrados, documentação e matriz atualizadas.

## 8. Entregáveis

- Especificação `docs/advanced/specifications/ADV-17.md` (ou localização equivalente já adotada).
- Relatório `docs/advanced/reports/ADV-17.md` seguindo [MODELO-RELATORIO.md](../MODELO-RELATORIO.md).
- Código, testes e fixtures necessários, evidências locais e atualização da matriz central, sem duplicar documentos de EXP/CON.
- ADR quando houver mudança de arquitetura, dependência crítica, formato persistido, licença ou segurança; pendências manuais e externas com procedimento de validação.

## 9. Instrução final

Execute efetivamente ADV-17, não entregue apenas análise. Preserve alterações locais, não realize commits/push/publicação, não simule evidências e não avance automaticamente para outra fase. Classifique o resultado como CONCLUÍDO, PARCIAL ou BLOQUEADO e apresente os requisitos atendidos, testes, limitações e próxima ação.
