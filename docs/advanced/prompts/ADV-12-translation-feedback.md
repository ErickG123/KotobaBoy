# ADV-12 — Translation Feedback e Versionamento

**Prompt de implementação para Codex — executar no repositório KotobaBoy.**

## 1. Objetivo e contexto

Permitir revisão e melhoria contínua da memória de tradução sem sobrescrever origem nem treinar automaticamente modelos.

Origem e escopo relacionado: EXP-05/06/12; CON-07/08.

Leia integralmente [REGRAS-GLOBAIS.md](../REGRAS-GLOBAIS.md) antes de alterar arquivos. Este prompt complementa as fases anteriores; faça auditoria real e implemente somente lacunas. Não trate caminhos, contratos ou comandos sugeridos como existentes sem verificação.

## 2. Dependências e preparação

[ADV-10 — AI Model Lab](ADV-10-ai-model-lab.md); [ADV-11 — Context Memory V2](ADV-11-context-memory-v2.md)

Verifique evidências das dependências e seus contratos reais. Uma fase parcial não bloqueia requisitos independentes; documente quais capacidades estão indisponíveis e não crie substitutos fictícios. Antes de editar, registre git status, regras aplicáveis, versões e baseline dos testes impactados. Defina os limites e os critérios de sucesso mensuráveis na especificação SDD.

## 3. Requisitos funcionais e técnicos

### ADV-12-R01

Audite memória de tradução, glossários e providers; modele cada versão com texto fonte/revisão, contexto, provider/modelo/prompt, idioma, escopo e data. Preserve saída bruta e versões corrigidas.

### ADV-12-R02

Implemente avaliações correta/parcial/incorreta/sem avaliação, comentário, edição de tradução literal/natural e comparação de versões/diff; permita promover revisão preferida explicitamente, restaurar anterior e resolver conflitos.

### ADV-12-R03

Integre correspondência exata/aproximada com identidade linguística e contexto, prioridade por escopo e regras de glossário. Não reutilize traduções de sentidos/ramos incompatíveis; indique fonte e semelhança sem confiança fictícia.

### ADV-12-R04

Implemente fluxos de revisão, reprocessamento opt-in e invalidação de cache/derivados; avaliações de IA separadas de revisão humana. Não transforme feedback em treinamento neural automático ou progresso de conhecimento.

### ADV-12-R05

UI dentro de histórico, Learning Studio e Companion quando adequado; busca por estado/revisão, export/import local com schema e proveniência, conflitos e isolamento.

### ADV-12-R06

Crie métricas de utilização de memória, taxa de correção e versões; denominadores explícitos e dados insuficientes marcados. Preservar texto japonês original, Unicode e histórico.

## 4. Arquitetura, contratos e dados

TranslationVersion { sourceRevision, provider, modelVersion, promptVersion, contextRefs, text, kind, parentId }, TranslationReview { versionId, rating, reviewerKind, note }, PreferredTranslation scoped. Transações para promoção e histórico, optimistic concurrency. Cache por revisão/contexto/provider, política versionada. Export sem credenciais, ROM ou dados de outros perfis.

Mapeie o fluxo de entrada → validação → execução → resultado → persistência/UI e as fronteiras de erro. Defina tipos, estados, invariantes, versionamento, ownership, limites e política de recuperação antes de implementar. Adapte a estrutura à arquitetura real; não introduza classes/crates/diretórios vazios. Quando houver evolução de schema, inclua migration incremental, teste de upgrade, integridade e rollback compatível. Quando houver UI, mantenha HTML/SCSS externos, interfaces em `.model.ts`, ícones existentes, acessibilidade, i18n conforme projeto e estados carregando/vazio/erro/indisponível reais.

## 5. Plano incremental de execução

1. Auditar a implementação e criar a matriz dos requisitos ADV-12-Rxx com referências ao código, testes e fases de origem. Registrar baseline e decisões pendentes.
2. Definir contratos, invariantes e testes de unidade/integração; implementar a menor mudança coerente primeiro. Preservar dados e compatibilidade.
3. Implementar integrações e interface/CLI aplicáveis, incluindo estados de falha, cancelamento, isolamento e persistência. Usar infraestrutura existente.
4. Executar casos de teste específicos abaixo, corrigir regressões e coletar evidências; separar mocks, integração real, QA manual e dados não disponíveis.
5. Atualizar documentação, matriz central, ADRs e instruções dos agentes se necessário. Encerrar com relatório de checkpoint antes da próxima fase.

## 6. Casos de teste e evidências obrigatórias

- **ADV-12-T01:** Revisão parcial, alteração humana, restauração, conflitos concorrentes, tradução exata vs similar, sentido diferente.
- **ADV-12-T02:** Mudança do texto original cria nova cadeia; não sobrescreve versão histórica; isolamento e invalidation.
- **ADV-12-T03:** Import malformado, duplicado, idioma incompatível; export seguro.
- **ADV-12-T04:** Playwright revisão/diff/promoção, consulta de memória e persistência desktop.

Para cada caso registre pré-condição, dados/fixture, passos, resultado esperado, resultado real, ambiente, versão e referência de evidência. Adicione casos de regressão para bugs encontrados. Não contabilize skips como passes. Execute quality gates globais proporcionais ao impacto, usando comandos efetivamente existentes.

## 7. Critérios de aceite

- [ ] Traduções e feedback versionados e reversíveis, com proveniência; revisão humana claramente identificada.
- [ ] Memória reaproveita apenas escopo adequado; nenhum treinamento ou envio externo implícito.
- [ ] Cada requisito Rxx possui teste/evidência ou bloqueio explícito; nenhuma duplicação de funcionalidades existentes.
- [ ] Arquitetura, segurança, desempenho e dados do usuário preservados.
- [ ] Testes impactados executados e resultados registrados, documentação e matriz atualizadas.

## 8. Entregáveis

- Especificação `docs/advanced/specifications/ADV-12.md` (ou localização equivalente já adotada).
- Relatório `docs/advanced/reports/ADV-12.md` seguindo [MODELO-RELATORIO.md](../MODELO-RELATORIO.md).
- Código, testes e fixtures necessários, evidências locais e atualização da matriz central, sem duplicar documentos de EXP/CON.
- ADR quando houver mudança de arquitetura, dependência crítica, formato persistido, licença ou segurança; pendências manuais e externas com procedimento de validação.

## 9. Instrução final

Execute efetivamente ADV-12, não entregue apenas análise. Preserve alterações locais, não realize commits/push/publicação, não simule evidências e não avance automaticamente para outra fase. Classifique o resultado como CONCLUÍDO, PARCIAL ou BLOQUEADO e apresente os requisitos atendidos, testes, limitações e próxima ação.
