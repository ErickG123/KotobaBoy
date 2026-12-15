# ADV-00 — Project Audit V3

**Prompt de implementação para Codex — executar no repositório KotobaBoy.**

## 1. Objetivo e contexto

Estabelecer baseline verificável do repositório e planejar a evolução sem duplicar módulos, sem confundir relatório com evidência.

Origem e escopo relacionado: EXP-00…23; CON-00…19; KB-UI-02; KB-AUX-QA-02.

Leia integralmente [REGRAS-GLOBAIS.md](../REGRAS-GLOBAIS.md) antes de alterar arquivos. Este prompt complementa as fases anteriores; faça auditoria real e implemente somente lacunas. Não trate caminhos, contratos ou comandos sugeridos como existentes sem verificação.

## 2. Dependências e preparação

Nenhuma fase ADV; leia o estado atual EXP/CON.

Verifique evidências das dependências e seus contratos reais. Uma fase parcial não bloqueia requisitos independentes; documente quais capacidades estão indisponíveis e não crie substitutos fictícios. Antes de editar, registre git status, regras aplicáveis, versões e baseline dos testes impactados. Defina os limites e os critérios de sucesso mensuráveis na especificação SDD.

## 3. Requisitos funcionais e técnicos

### ADV-00-R01

Inventarie rotas, componentes, serviços/stores, crates, módulos, comandos/eventos IPC, schema/migrations, workers, providers, assets, scripts, testes e workflows; identifique consumidores e fronteiras.

### ADV-00-R02

Cruze cada requisito ADV com EXP/CON e código, classifique estado real e registre lacunas. Verifique especialmente gravação A/V, glifos, decoders, TTS, JLPT, portable mode, backups, LAN, component manager, sandbox e consoles adicionais.

### ADV-00-R03

Reproduza baseline de QA web, desktop, segurança, upgrade e performance; os valores históricos 29/29, 3/3, 65/65 e 4/4 são referências reportadas, não metas nem resultados atuais. Diferencie PCM produzido, consumido e áudio audível; ocr_status não é inferência.

### ADV-00-R04

Mapeie dados autorizados, dependências/licenças, versões, hardware disponível e gates manuais. Identifique risco e caminho crítico por fase; preserve bloqueios de plugins/SNES/NDS e publicação.

### ADV-00-R05

Crie inventário de regras AGENTS.md/.agents e enforcement, baseline visual UI-V2 e matriz de capacidades reais de cada console/provider. Revise schema atual sem presumir v31.

### ADV-00-R06

Centralize backlog com IDs, categorias, estados, evidências, dependências, owner técnico por função e prioridade. Crie checklist manual e plano de execução com gates explícitos.

## 4. Arquitetura, contratos e dados

Modelo proposto: RequirementRecord { id, sourceIds, phase, capability, implementationRefs, testRefs, evidenceRefs, category, state, dependencies, blockers, acceptance }. Reutilize status.json existente se possível; esquema versionado e validação de integridade. Inventário em JSON/CSV e resumo Markdown com links relativos; snapshots de métricas datados. Sem mudanças funcionais fora de correções mínimas de infraestrutura justificadas. Não invente responsável nominal nem atribua aprovação humana. O baseline deve permitir reproduzir execução com versão, ambiente e comandos.

Mapeie o fluxo de entrada → validação → execução → resultado → persistência/UI e as fronteiras de erro. Defina tipos, estados, invariantes, versionamento, ownership, limites e política de recuperação antes de implementar. Adapte a estrutura à arquitetura real; não introduza classes/crates/diretórios vazios. Quando houver evolução de schema, inclua migration incremental, teste de upgrade, integridade e rollback compatível. Quando houver UI, mantenha HTML/SCSS externos, interfaces em `.model.ts`, ícones existentes, acessibilidade, i18n conforme projeto e estados carregando/vazio/erro/indisponível reais.

## 5. Plano incremental de execução

1. Auditar a implementação e criar a matriz dos requisitos ADV-00-Rxx com referências ao código, testes e fases de origem. Registrar baseline e decisões pendentes.
2. Definir contratos, invariantes e testes de unidade/integração; implementar a menor mudança coerente primeiro. Preservar dados e compatibilidade.
3. Implementar integrações e interface/CLI aplicáveis, incluindo estados de falha, cancelamento, isolamento e persistência. Usar infraestrutura existente.
4. Executar casos de teste específicos abaixo, corrigir regressões e coletar evidências; separar mocks, integração real, QA manual e dados não disponíveis.
5. Atualizar documentação, matriz central, ADRs e instruções dos agentes se necessário. Encerrar com relatório de checkpoint antes da próxima fase.

## 6. Casos de teste e evidências obrigatórias

- **ADV-00-T01:** Validador rejeita ID duplicado, dependência inexistente, ciclo e VERIFIED sem evidência.
- **ADV-00-T02:** Execute suites reais disponíveis, registre falhas pré-existentes e skips; compare inventário de comandos com manifests.
- **ADV-00-T03:** Verifique cobertura de cada fase ADV e pendência CON, inclusive itens não aplicáveis e bloqueados.
- **ADV-00-T04:** Reproduza smoke desktop com homebrew; FireRed apenas se explicitamente opt-in e isolado.

Para cada caso registre pré-condição, dados/fixture, passos, resultado esperado, resultado real, ambiente, versão e referência de evidência. Adicione casos de regressão para bugs encontrados. Não contabilize skips como passes. Execute quality gates globais proporcionais ao impacto, usando comandos efetivamente existentes.

## 7. Critérios de aceite

- [ ] Todos os 24 ADV mapeados com evidência ou lacuna; nenhum bloqueio anterior apagado.
- [ ] Baseline reproduzível ou indisponibilidade documentada; plano de execução e dependências sem ciclos.
- [ ] Nenhuma funcionalidade marcada concluída com base somente em relatório histórico.
- [ ] Cada requisito Rxx possui teste/evidência ou bloqueio explícito; nenhuma duplicação de funcionalidades existentes.
- [ ] Arquitetura, segurança, desempenho e dados do usuário preservados.
- [ ] Testes impactados executados e resultados registrados, documentação e matriz atualizadas.

## 8. Entregáveis

- Especificação `docs/advanced/specifications/ADV-00.md` (ou localização equivalente já adotada).
- Relatório `docs/advanced/reports/ADV-00.md` seguindo [MODELO-RELATORIO.md](../MODELO-RELATORIO.md).
- Código, testes e fixtures necessários, evidências locais e atualização da matriz central, sem duplicar documentos de EXP/CON.
- ADR quando houver mudança de arquitetura, dependência crítica, formato persistido, licença ou segurança; pendências manuais e externas com procedimento de validação.

## 9. Instrução final

Execute efetivamente ADV-00, não entregue apenas análise. Preserve alterações locais, não realize commits/push/publicação, não simule evidências e não avance automaticamente para outra fase. Classifique o resultado como CONCLUÍDO, PARCIAL ou BLOQUEADO e apresente os requisitos atendidos, testes, limitações e próxima ação.
