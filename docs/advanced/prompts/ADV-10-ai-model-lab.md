# ADV-10 — AI Model Lab

**Prompt de implementação para Codex — executar no repositório KotobaBoy.**

## 1. Objetivo e contexto

Comparar modelos locais e selecionar providers por tarefa mediante qualidade, custo de recursos e privacidade medidos.

Origem e escopo relacionado: EXP-05/09/15/17; CON-06/07/11/12.

Leia integralmente [REGRAS-GLOBAIS.md](../REGRAS-GLOBAIS.md) antes de alterar arquivos. Este prompt complementa as fases anteriores; faça auditoria real e implemente somente lacunas. Não trate caminhos, contratos ou comandos sugeridos como existentes sem verificação.

## 2. Dependências e preparação

[ADV-00 — Project Audit V3](ADV-00-project-audit-v3.md); [ADV-04 — Dialogue Reconstruction Engine](ADV-04-dialogue-reconstruction.md)

Verifique evidências das dependências e seus contratos reais. Uma fase parcial não bloqueia requisitos independentes; documente quais capacidades estão indisponíveis e não crie substitutos fictícios. Antes de editar, registre git status, regras aplicáveis, versões e baseline dos testes impactados. Defina os limites e os critérios de sucesso mensuráveis na especificação SDD.

## 3. Requisitos funcionais e técnicos

### ADV-10-R01

Inventarie Ollama/providers atuais, modelos instalados, hardware e licenças. Não baixe modelos grandes ou acesse APIs pagas sem consentimento; use recursos locais existentes primeiro.

### ADV-10-R02

Defina tarefas: tradução JP–PT literal/natural, gramática, definição contextual, reconstrução, entidades, avaliação livre e antisspoiler. Modele contrato de entrada/saída estruturado com validação, versionamento de prompt/modelo/parametros.

### ADV-10-R03

Implemente harness de avaliação com corpus autorizado, splits, rubricas versionadas, referências e revisão humana. Métricas de formato, fidelidade, alucinação, aderência ao contexto, latência cold/warm, tokens quando reais, CPU/RSS/VRAM quando mensuráveis.

### ADV-10-R04

Compare execuções sob condições iguais, seed/temperatura quando suportadas; preserve variabilidade, não trate LLM juiz como autoridade única. Registre modelos ausentes, falhas e resultados incompletos.

### ADV-10-R05

UI para escolher tarefa, modelo, dataset, executar/cancelar job, comparar outputs lado a lado, filtros, export local e aprovar roteamento por tarefa. Não altere provider de produção automaticamente com base em um único score.

### ADV-10-R06

Implemente roteamento explícito com fallback autorizado, limites de concorrência, timeout, streaming, cancelamento e orçamento de contexto. Trate prompts importados como dados não confiáveis, sem executar ferramentas ou acessar arquivos arbitrários.

### ADV-10-R07

Para rubricas de interpretação livre e chat, permita múltiplas respostas aceitáveis, revisão independente, comparação entre avaliadores, reavaliação de tentativas antigas e registro de desacordo. Se não houver revisores humanos, mantenha resultados provisórios e gate pendente.

## 4. Arquitetura, contratos e dados

ModelDescriptor, TaskDefinition, PromptRevision, EvaluationDataset, EvaluationRun, Rating { rubricVersion, reviewerKind, evidence }, TaskRoutingPolicy. Persistência de run e metadados; outputs sensíveis locais, sem logs brutos por padrão. Integre Component Manager para disponibilidade e licença, Background Task Center quando existente. Provider externo só com opt-in explícito. Roteamento deve validar capacidade de cada modelo e reportar fallback.

Mapeie o fluxo de entrada → validação → execução → resultado → persistência/UI e as fronteiras de erro. Defina tipos, estados, invariantes, versionamento, ownership, limites e política de recuperação antes de implementar. Adapte a estrutura à arquitetura real; não introduza classes/crates/diretórios vazios. Quando houver evolução de schema, inclua migration incremental, teste de upgrade, integridade e rollback compatível. Quando houver UI, mantenha HTML/SCSS externos, interfaces em `.model.ts`, ícones existentes, acessibilidade, i18n conforme projeto e estados carregando/vazio/erro/indisponível reais.

## 5. Plano incremental de execução

1. Auditar a implementação e criar a matriz dos requisitos ADV-10-Rxx com referências ao código, testes e fases de origem. Registrar baseline e decisões pendentes.
2. Definir contratos, invariantes e testes de unidade/integração; implementar a menor mudança coerente primeiro. Preservar dados e compatibilidade.
3. Implementar integrações e interface/CLI aplicáveis, incluindo estados de falha, cancelamento, isolamento e persistência. Usar infraestrutura existente.
4. Executar casos de teste específicos abaixo, corrigir regressões e coletar evidências; separar mocks, integração real, QA manual e dados não disponíveis.
5. Atualizar documentação, matriz central, ADRs e instruções dos agentes se necessário. Encerrar com relatório de checkpoint antes da próxima fase.

## 6. Casos de teste e evidências obrigatórias

- **ADV-10-T01:** Mock estrito de timeout, streaming parcial, schema inválido, cancelamento, modelo indisponível, fallback desabilitado.
- **ADV-10-T02:** Teste real local se modelo instalado; repetições e medição de recursos, sem chamadas externas automáticas.
- **ADV-10-T03:** Dataset holdout separado e revisão humana pendente quando ausente; prompt injection em textos não dispara ações.
- **ADV-10-T04:** Playwright comparação, alteração de política e cancelamento; regressão de emulação durante inferência.

Para cada caso registre pré-condição, dados/fixture, passos, resultado esperado, resultado real, ambiente, versão e referência de evidência. Adicione casos de regressão para bugs encontrados. Não contabilize skips como passes. Execute quality gates globais proporcionais ao impacto, usando comandos efetivamente existentes.

## 7. Critérios de aceite

- [ ] Runs reproduzíveis com proveniência, métricas e falhas reais; sem ranking falso de modelos.
- [ ] Roteamento por tarefa configurável, local-first e sem prejudicar emulação; avaliação humana separada.
- [ ] Cada requisito Rxx possui teste/evidência ou bloqueio explícito; nenhuma duplicação de funcionalidades existentes.
- [ ] Arquitetura, segurança, desempenho e dados do usuário preservados.
- [ ] Testes impactados executados e resultados registrados, documentação e matriz atualizadas.

## 8. Entregáveis

- Especificação `docs/advanced/specifications/ADV-10.md` (ou localização equivalente já adotada).
- Relatório `docs/advanced/reports/ADV-10.md` seguindo [MODELO-RELATORIO.md](../MODELO-RELATORIO.md).
- Código, testes e fixtures necessários, evidências locais e atualização da matriz central, sem duplicar documentos de EXP/CON.
- ADR quando houver mudança de arquitetura, dependência crítica, formato persistido, licença ou segurança; pendências manuais e externas com procedimento de validação.

## 9. Instrução final

Execute efetivamente ADV-10, não entregue apenas análise. Preserve alterações locais, não realize commits/push/publicação, não simule evidências e não avance automaticamente para outra fase. Classifique o resultado como CONCLUÍDO, PARCIAL ou BLOQUEADO e apresente os requisitos atendidos, testes, limitações e próxima ação.
