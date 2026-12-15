# ADV-20 — Architecture Review V3

**Prompt de implementação para Codex — executar no repositório KotobaBoy.**

## 1. Objetivo e contexto

Revisar arquitetura após expansão, corrigir acoplamento e consolidar contratos sem reescrever o projeto.

Origem e escopo relacionado: KB-ARCH-01; KB-REF-01/02; KB-AUX-AGENTS-01.

Leia integralmente [REGRAS-GLOBAIS.md](../REGRAS-GLOBAIS.md) antes de alterar arquivos. Este prompt complementa as fases anteriores; faça auditoria real e implemente somente lacunas. Não trate caminhos, contratos ou comandos sugeridos como existentes sem verificação.

## 2. Dependências e preparação

[ADV-00 — Project Audit V3](ADV-00-project-audit-v3.md); [ADV-02 — Hybrid Extraction Engine V2](ADV-02-hybrid-extraction-engine-v2.md); [ADV-06 — Japanese Learning Studio](ADV-06-japanese-learning-studio.md); [ADV-14 — Workspace Manager e múltiplas janelas](ADV-14-workspace-manager.md); [ADV-17 — Observability e Structured Logging](ADV-17-observability.md); [ADV-19 — Setup, Component and Update Center](ADV-19-setup-update-center.md)

Verifique evidências das dependências e seus contratos reais. Uma fase parcial não bloqueia requisitos independentes; documente quais capacidades estão indisponíveis e não crie substitutos fictícios. Antes de editar, registre git status, regras aplicáveis, versões e baseline dos testes impactados. Defina os limites e os critérios de sucesso mensuráveis na especificação SDD.

## 3. Requisitos funcionais e técnicos

### ADV-20-R01

Inventarie todos arquivos próprios TS/Rust/Python, responsabilidades, dependências, consumidores, tipos, funções, efeitos e complexidade; classifique KEEP/EXTRACT/SPLIT/MOVE/CONSOLIDATE/REMOVE/REVIEW.

### ADV-20-R02

Angular: preserve feature-based, HTML/SCSS externos, interfaces .model.ts, aliases, Signals, zoneless, adapters IPC, shared transversal. Extraia funções puras, mappers/validators/factories com benefício real; elimine duplicações semanticamente equivalentes e ciclos.

### ADV-20-R03

Rust: inventarie structs/enums/traits/impls, API pública, crates, módulos, visibilidade e ownership; extraia tipos compartilhados e funções em módulos semânticos, não um arquivo por struct nem crate common indiscriminado. Preserve ABI, RAII, lifetimes e segurança de thread.

### ADV-20-R04

Audite IPC: comandos/eventos, payloads Serde, versões, erros, capabilities, consumidores e compatibilidade. Avalie geração de contratos TS se justificável, testes de schema/round-trip e versionamento explícito para mudanças; não introduza rede ou API externa desnecessária.

### ADV-20-R05

Revise migrations, índices, queries, recursos, listeners, processos, locks, clones, caches e dependências. Preserve lockfiles e comportamento; avalie vulnerabilidades/licenças com ferramentas reais e evidência, sem upgrade geral.

### ADV-20-R06

Revise AGENTS.md/.agents, skills, workflows, links, regras de arquitetura e enforcement AST/ESLint/Cargo; valide descoberta real e exemplos negativos/positivos. Atualize ADRs e mapa arquitetural; nenhuma nova feature fora do escopo.

## 4. Arquitetura, contratos e dados

Matriz por arquivo/símbolo com origem, destino, consumidores, justificativa, visibilidade e testes. Dependências permitidas explícitas; API pública controlada. Contratos IPC com versão compatível e fixtures cross-language; gerados isolados. Lints workspace e AST para interfaces/inline/imports; não use regex como parser principal. Refatore em lotes pequenos com baseline e testes por lote.

Mapeie o fluxo de entrada → validação → execução → resultado → persistência/UI e as fronteiras de erro. Defina tipos, estados, invariantes, versionamento, ownership, limites e política de recuperação antes de implementar. Adapte a estrutura à arquitetura real; não introduza classes/crates/diretórios vazios. Quando houver evolução de schema, inclua migration incremental, teste de upgrade, integridade e rollback compatível. Quando houver UI, mantenha HTML/SCSS externos, interfaces em `.model.ts`, ícones existentes, acessibilidade, i18n conforme projeto e estados carregando/vazio/erro/indisponível reais.

## 5. Plano incremental de execução

1. Auditar a implementação e criar a matriz dos requisitos ADV-20-Rxx com referências ao código, testes e fases de origem. Registrar baseline e decisões pendentes.
2. Definir contratos, invariantes e testes de unidade/integração; implementar a menor mudança coerente primeiro. Preservar dados e compatibilidade.
3. Implementar integrações e interface/CLI aplicáveis, incluindo estados de falha, cancelamento, isolamento e persistência. Usar infraestrutura existente.
4. Executar casos de teste específicos abaixo, corrigir regressões e coletar evidências; separar mocks, integração real, QA manual e dados não disponíveis.
5. Atualizar documentação, matriz central, ADRs e instruções dos agentes se necessário. Encerrar com relatório de checkpoint antes da próxima fase.

## 6. Casos de teste e evidências obrigatórias

- **ADV-20-T01:** AST detecta interface fora de .model.ts, inline template/style e imports proibidos; fixtures legítimas permitidas.
- **ADV-20-T02:** Cargo fmt/clippy/check/test e testes ABI/Serde, incompatibilidade de payload, migrations.
- **ADV-20-T03:** Vitest/Playwright web/desktop, comparação de screenshots e fluxo OCR/áudio.
- **ADV-20-T04:** Benchmark de caminhos críticos antes/depois; governança links e comandos válidos.

Para cada caso registre pré-condição, dados/fixture, passos, resultado esperado, resultado real, ambiente, versão e referência de evidência. Adicione casos de regressão para bugs encontrados. Não contabilize skips como passes. Execute quality gates globais proporcionais ao impacto, usando comandos efetivamente existentes.

## 7. Critérios de aceite

- [ ] Zero novas violações obrigatórias, inventário e justificativas de extração; comportamento e contratos preservados.
- [ ] Enforcement e regras atualizados, sem regressão demonstrada ou pendência registrada.
- [ ] Cada requisito Rxx possui teste/evidência ou bloqueio explícito; nenhuma duplicação de funcionalidades existentes.
- [ ] Arquitetura, segurança, desempenho e dados do usuário preservados.
- [ ] Testes impactados executados e resultados registrados, documentação e matriz atualizadas.

## 8. Entregáveis

- Especificação `docs/advanced/specifications/ADV-20.md` (ou localização equivalente já adotada).
- Relatório `docs/advanced/reports/ADV-20.md` seguindo [MODELO-RELATORIO.md](../MODELO-RELATORIO.md).
- Código, testes e fixtures necessários, evidências locais e atualização da matriz central, sem duplicar documentos de EXP/CON.
- ADR quando houver mudança de arquitetura, dependência crítica, formato persistido, licença ou segurança; pendências manuais e externas com procedimento de validação.

## 9. Instrução final

Execute efetivamente ADV-20, não entregue apenas análise. Preserve alterações locais, não realize commits/push/publicação, não simule evidências e não avance automaticamente para outra fase. Classifique o resultado como CONCLUÍDO, PARCIAL ou BLOQUEADO e apresente os requisitos atendidos, testes, limitações e próxima ação.
