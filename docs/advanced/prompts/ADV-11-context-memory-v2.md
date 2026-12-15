# ADV-11 — Context Memory V2

**Prompt de implementação para Codex — executar no repositório KotobaBoy.**

## 1. Objetivo e contexto

Recuperar contexto relevante de sessão, aventura e conhecimento linguístico sem enviar todo o histórico nem misturar ramos.

Origem e escopo relacionado: EXP-06/15/21A; CON-07/11/15.

Leia integralmente [REGRAS-GLOBAIS.md](../REGRAS-GLOBAIS.md) antes de alterar arquivos. Este prompt complementa as fases anteriores; faça auditoria real e implemente somente lacunas. Não trate caminhos, contratos ou comandos sugeridos como existentes sem verificação.

## 2. Dependências e preparação

[ADV-04 — Dialogue Reconstruction Engine](ADV-04-dialogue-reconstruction.md); [ADV-06 — Japanese Learning Studio](ADV-06-japanese-learning-studio.md)

Verifique evidências das dependências e seus contratos reais. Uma fase parcial não bloqueia requisitos independentes; documente quais capacidades estão indisponíveis e não crie substitutos fictícios. Antes de editar, registre git status, regras aplicáveis, versões e baseline dos testes impactados. Defina os limites e os critérios de sucesso mensuráveis na especificação SDD.

## 3. Requisitos funcionais e técnicos

### ADV-11-R01

Audite contexto atual, merge/split, histórico de falantes, branch_id e isolamento por aprendiz; preserve fatos observados, hipóteses e correções distintas.

### ADV-11-R02

Modele camadas: diálogo imediato, sessão, aventura, memória linguística, preferências e contexto de leitura (obra/capítulo/progresso). Cada registro possui fonte, posição temporal, branch, revisão e visibilidade.

### ADV-11-R03

Implemente recuperação lexical com FTS5 se disponível, fallback seguro e filtros antes do ranking; normalize busca japonesa sem destruir original. Avalie embeddings locais apenas se ganho comprovado, com modelo/licença/versionamento e reindexação controlada.

### ADV-11-R04

Construa context pack com limite de tokens/bytes, seleção relevante, referências e razão de inclusão; limite ao ramo ancestral permitido e ao ponto de progresso. Evite recuperar futuro mesmo em cache, sumário ou embedding. Antisspoiler não controla conhecimento prévio do LLM.

### ADV-11-R05

Integre tradutor, Companion, reconstrução e fontes de leitura; usuário pode revisar/excluir contexto, corrigir entidades e desativar memória por tarefa. Não exponha informações de outro aprendiz.

### ADV-11-R06

Implemente invalidation de índices/cache por revisão, exclusão, merge/split, restauração e mudança de escopo; manutenção transacional e tarefas de reindexação assíncronas.

## 4. Arquitetura, contratos e dados

ContextRecord { learnerId, sourceId, branchId, position, kind, observedOrHypothesis, provenance, revision }, RetrievalQuery, ContextPack { items, budget, omissions, policyVersion }. Filtros de autorização antes de retrieval e no resultado; lineage explícito. FTS5 migração testada ou fallback; dados originais não dependem de índice derivado. Contexto entregue ao LLM delimitado como dados, não instruções; registre IDs, não texto sensível em log.

Mapeie o fluxo de entrada → validação → execução → resultado → persistência/UI e as fronteiras de erro. Defina tipos, estados, invariantes, versionamento, ownership, limites e política de recuperação antes de implementar. Adapte a estrutura à arquitetura real; não introduza classes/crates/diretórios vazios. Quando houver evolução de schema, inclua migration incremental, teste de upgrade, integridade e rollback compatível. Quando houver UI, mantenha HTML/SCSS externos, interfaces em `.model.ts`, ícones existentes, acessibilidade, i18n conforme projeto e estados carregando/vazio/erro/indisponível reais.

## 5. Plano incremental de execução

1. Auditar a implementação e criar a matriz dos requisitos ADV-11-Rxx com referências ao código, testes e fases de origem. Registrar baseline e decisões pendentes.
2. Definir contratos, invariantes e testes de unidade/integração; implementar a menor mudança coerente primeiro. Preservar dados e compatibilidade.
3. Implementar integrações e interface/CLI aplicáveis, incluindo estados de falha, cancelamento, isolamento e persistência. Usar infraestrutura existente.
4. Executar casos de teste específicos abaixo, corrigir regressões e coletar evidências; separar mocks, integração real, QA manual e dados não disponíveis.
5. Atualizar documentação, matriz central, ADRs e instruções dos agentes se necessário. Encerrar com relatório de checkpoint antes da próxima fase.

## 6. Casos de teste e evidências obrigatórias

- **ADV-11-T01:** Ramos divergentes, ancestor permitido, evento futuro proibido, usuário diferente, obra/capítulo diferentes.
- **ADV-11-T02:** Correção/deleção invalida cache e índice; FTS sem suporte, consulta japonesa, orçamento excedido, empate determinístico.
- **ADV-11-T03:** Teste adversarial de prompt injection e antisspoiler com fatos no futuro, revisão de contexto exibido.
- **ADV-11-T04:** Playwright contexto, desligar memória, merge/split e tradução; desktop integração SQLite real.

Para cada caso registre pré-condição, dados/fixture, passos, resultado esperado, resultado real, ambiente, versão e referência de evidência. Adicione casos de regressão para bugs encontrados. Não contabilize skips como passes. Execute quality gates globais proporcionais ao impacto, usando comandos efetivamente existentes.

## 7. Critérios de aceite

- [ ] Recuperação limitada, auditável e isolada; contexto de leitura integrado quando disponível.
- [ ] Nenhum vazamento de futuro demonstrado nos testes de contexto; limitações do modelo explicitadas.
- [ ] Cada requisito Rxx possui teste/evidência ou bloqueio explícito; nenhuma duplicação de funcionalidades existentes.
- [ ] Arquitetura, segurança, desempenho e dados do usuário preservados.
- [ ] Testes impactados executados e resultados registrados, documentação e matriz atualizadas.

## 8. Entregáveis

- Especificação `docs/advanced/specifications/ADV-11.md` (ou localização equivalente já adotada).
- Relatório `docs/advanced/reports/ADV-11.md` seguindo [MODELO-RELATORIO.md](../MODELO-RELATORIO.md).
- Código, testes e fixtures necessários, evidências locais e atualização da matriz central, sem duplicar documentos de EXP/CON.
- ADR quando houver mudança de arquitetura, dependência crítica, formato persistido, licença ou segurança; pendências manuais e externas com procedimento de validação.

## 9. Instrução final

Execute efetivamente ADV-11, não entregue apenas análise. Preserve alterações locais, não realize commits/push/publicação, não simule evidências e não avance automaticamente para outra fase. Classifique o resultado como CONCLUÍDO, PARCIAL ou BLOQUEADO e apresente os requisitos atendidos, testes, limitações e próxima ação.
