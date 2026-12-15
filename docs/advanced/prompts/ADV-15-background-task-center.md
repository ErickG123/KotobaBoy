# ADV-15 — Background Task Center e Notification Center

**Prompt de implementação para Codex — executar no repositório KotobaBoy.**

## 1. Objetivo e contexto

Centralizar tarefas demoradas, progresso, falhas, cancelamento e notificações sem bloquear jogo.

Origem e escopo relacionado: EXP-02/05/11/15/17; CON-04/12.

Leia integralmente [REGRAS-GLOBAIS.md](../REGRAS-GLOBAIS.md) antes de alterar arquivos. Este prompt complementa as fases anteriores; faça auditoria real e implemente somente lacunas. Não trate caminhos, contratos ou comandos sugeridos como existentes sem verificação.

## 2. Dependências e preparação

[ADV-00 — Project Audit V3](ADV-00-project-audit-v3.md)

Verifique evidências das dependências e seus contratos reais. Uma fase parcial não bloqueia requisitos independentes; documente quais capacidades estão indisponíveis e não crie substitutos fictícios. Antes de editar, registre git status, regras aplicáveis, versões e baseline dos testes impactados. Defina os limites e os critérios de sucesso mensuráveis na especificação SDD.

## 3. Requisitos funcionais e técnicos

### ADV-15-R01

Inventarie jobs OCR, tradução, NLP, TTS, download, import, backup, indexing, gravação e avaliação IA. Reutilize filas e workers existentes; centralize observabilidade, não execução de todos em uma fila global.

### ADV-15-R02

Defina lifecycle queued/running/completed/failed/cancel_requested/cancelled/interrupted; transições legais, correlation IDs, scope, timestamps e progress determinate/indeterminate. Não invente porcentagem quando provider não oferece total.

### ADV-15-R03

Implemente registry/snapshot e eventos incrementais com seq, reconexão, backpressure e limites; exiba progresso, duração, erro acionável, retry somente para operações idempotentes e cancelamento conforme capacidade.

### ADV-15-R04

Notification Center local com severidade, dedup, ações permitidas, histórico limitado, lido/não lido, configurações e política de retenção. Evite spam de notificações a cada frame.

### ADV-15-R05

Integre status bar, toasts e painel de tarefas; não bloqueie UI com overlay global. Filtre por jogo/sessão/perfil; tarefas antigas não sobrescrevem resultados novos.

### ADV-15-R06

Persista apenas metadados necessários, recupere jobs interrompidos após crash sem relançar automaticamente operações destrutivas ou externas; redact caminhos, textos e secrets.

## 4. Arquitetura, contratos e dados

TaskDescriptor { id, kind, scope, state, progress?, canCancel, retryPolicy, correlationId }, TaskEvent { seq, state, at }, NotificationRecord. Adapters por executor, snapshot autoritativo e sequência de eventos; transições monotônicas; filas limitadas por recurso. Error envelope compartilhado conforme ADV-17. UI suporta agrupamento, filtro e limpeza controlada.

Mapeie o fluxo de entrada → validação → execução → resultado → persistência/UI e as fronteiras de erro. Defina tipos, estados, invariantes, versionamento, ownership, limites e política de recuperação antes de implementar. Adapte a estrutura à arquitetura real; não introduza classes/crates/diretórios vazios. Quando houver evolução de schema, inclua migration incremental, teste de upgrade, integridade e rollback compatível. Quando houver UI, mantenha HTML/SCSS externos, interfaces em `.model.ts`, ícones existentes, acessibilidade, i18n conforme projeto e estados carregando/vazio/erro/indisponível reais.

## 5. Plano incremental de execução

1. Auditar a implementação e criar a matriz dos requisitos ADV-15-Rxx com referências ao código, testes e fases de origem. Registrar baseline e decisões pendentes.
2. Definir contratos, invariantes e testes de unidade/integração; implementar a menor mudança coerente primeiro. Preservar dados e compatibilidade.
3. Implementar integrações e interface/CLI aplicáveis, incluindo estados de falha, cancelamento, isolamento e persistência. Usar infraestrutura existente.
4. Executar casos de teste específicos abaixo, corrigir regressões e coletar evidências; separar mocks, integração real, QA manual e dados não disponíveis.
5. Atualizar documentação, matriz central, ADRs e instruções dos agentes se necessário. Encerrar com relatório de checkpoint antes da próxima fase.

## 6. Casos de teste e evidências obrigatórias

- **ADV-15-T01:** Job lento, fila cheia, progresso desconhecido, erro, cancelamento race com conclusão, retry não permitido.
- **ADV-15-T02:** Reload/reconexão, eventos duplicados/fora de ordem, troca de sessão, restart e interrupção.
- **ADV-15-T03:** Notificações deduplicadas, privacidade, retenção e ações autorizadas.
- **ADV-15-T04:** Playwright durante OCR com gameplay; teste Rust de transições e limite de fila.

Para cada caso registre pré-condição, dados/fixture, passos, resultado esperado, resultado real, ambiente, versão e referência de evidência. Adicione casos de regressão para bugs encontrados. Não contabilize skips como passes. Execute quality gates globais proporcionais ao impacto, usando comandos efetivamente existentes.

## 7. Critérios de aceite

- [ ] Tarefas reais visíveis e canceláveis quando suportado, sem porcentagens ou ações fictícias.
- [ ] Emulação continua responsiva e histórico é limitado e isolado.
- [ ] Cada requisito Rxx possui teste/evidência ou bloqueio explícito; nenhuma duplicação de funcionalidades existentes.
- [ ] Arquitetura, segurança, desempenho e dados do usuário preservados.
- [ ] Testes impactados executados e resultados registrados, documentação e matriz atualizadas.

## 8. Entregáveis

- Especificação `docs/advanced/specifications/ADV-15.md` (ou localização equivalente já adotada).
- Relatório `docs/advanced/reports/ADV-15.md` seguindo [MODELO-RELATORIO.md](../MODELO-RELATORIO.md).
- Código, testes e fixtures necessários, evidências locais e atualização da matriz central, sem duplicar documentos de EXP/CON.
- ADR quando houver mudança de arquitetura, dependência crítica, formato persistido, licença ou segurança; pendências manuais e externas com procedimento de validação.

## 9. Instrução final

Execute efetivamente ADV-15, não entregue apenas análise. Preserve alterações locais, não realize commits/push/publicação, não simule evidências e não avance automaticamente para outra fase. Classifique o resultado como CONCLUÍDO, PARCIAL ou BLOQUEADO e apresente os requisitos atendidos, testes, limitações e próxima ação.
