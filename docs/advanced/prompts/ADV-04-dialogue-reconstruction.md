# ADV-04 — Dialogue Reconstruction Engine

**Prompt de implementação para Codex — executar no repositório KotobaBoy.**

## 1. Objetivo e contexto

Reconstruir sequências de caixas de diálogo em unidades linguísticas, preservando fragmentos e evitando juntar textos de contextos distintos.

Origem e escopo relacionado: EXP-02/05/06/13; CON-04/07/10.

Leia integralmente [REGRAS-GLOBAIS.md](../REGRAS-GLOBAIS.md) antes de alterar arquivos. Este prompt complementa as fases anteriores; faça auditoria real e implemente somente lacunas. Não trate caminhos, contratos ou comandos sugeridos como existentes sem verificação.

## 2. Dependências e preparação

[ADV-02 — Hybrid Extraction Engine V2](ADV-02-hybrid-extraction-engine-v2.md)

Verifique evidências das dependências e seus contratos reais. Uma fase parcial não bloqueia requisitos independentes; documente quais capacidades estão indisponíveis e não crie substitutos fictícios. Antes de editar, registre git status, regras aplicáveis, versões e baseline dos testes impactados. Defina os limites e os critérios de sucesso mensuráveis na especificação SDD.

## 3. Requisitos funcionais e técnicos

### ADV-04-R01

Modele fragmentos imutáveis, ordem por frame e timestamp monotônico, região, sessão, branch, speaker confirmado/estimado, fonte e revisão. Preserve quebras, texto progressivo e controle de página.

### ADV-04-R02

Implemente heurísticas explícitas de continuidade: estabilidade, mudança de página, pontuação, sobreposição parcial, continuidade sintática e contexto observado. Separe menus, HUD, caixas simultâneas, speaker diferente, reset/load state e troca de sessão.

### ADV-04-R03

Crie candidatos a agrupamento com razões e incerteza; não invente texto para preencher lacunas. Dedup por sequência e região, não globalmente: repetição legítima deve permanecer.

### ADV-04-R04

UI para revisar, unir, separar, reordenar e desfazer; visualize origem, status e evidências. Mantenha texto original, versão reconstruída e correções separadas.

### ADV-04-R05

Integre ao tradutor, NLP, timeline e memória contextual; invalide derivados quando revisão mudar, não sobrescreva traduções ou progresso histórico silenciosamente. Controle antisspoiler por ramo e limite temporal.

### ADV-04-R06

Crie corpus de pares/séries autorizadas com labels JOIN/SPLIT/UNCERTAIN, métrica de fronteiras, taxa de fusões incorretas, recall e latência. Revisão humana antes de afirmar qualidade linguística.

## 4. Arquitetura, contratos e dados

DialogueFragment, ReconstructionProposal { fragmentIds, edges, reasons, revision, status }, DialogueUnit { orderedFragments, rawJoined, normalized, provenance, branchId }. Operações merge/split transacionais, lineage e optimistic revision. Não dependa exclusivamente de LLM; heurísticas determinísticas primeiro e provider opcional com validação. Política de janela limitada para não acumular histórico ilimitado.

Mapeie o fluxo de entrada → validação → execução → resultado → persistência/UI e as fronteiras de erro. Defina tipos, estados, invariantes, versionamento, ownership, limites e política de recuperação antes de implementar. Adapte a estrutura à arquitetura real; não introduza classes/crates/diretórios vazios. Quando houver evolução de schema, inclua migration incremental, teste de upgrade, integridade e rollback compatível. Quando houver UI, mantenha HTML/SCSS externos, interfaces em `.model.ts`, ícones existentes, acessibilidade, i18n conforme projeto e estados carregando/vazio/erro/indisponível reais.

## 5. Plano incremental de execução

1. Auditar a implementação e criar a matriz dos requisitos ADV-04-Rxx com referências ao código, testes e fases de origem. Registrar baseline e decisões pendentes.
2. Definir contratos, invariantes e testes de unidade/integração; implementar a menor mudança coerente primeiro. Preservar dados e compatibilidade.
3. Implementar integrações e interface/CLI aplicáveis, incluindo estados de falha, cancelamento, isolamento e persistência. Usar infraestrutura existente.
4. Executar casos de teste específicos abaixo, corrigir regressões e coletar evidências; separar mocks, integração real, QA manual e dados não disponíveis.
5. Atualizar documentação, matriz central, ADRs e instruções dos agentes se necessário. Encerrar com relatório de checkpoint antes da próxima fase.

## 6. Casos de teste e evidências obrigatórias

- **ADV-04-T01:** Frase partida em duas caixas, texto progressivo, repetição legítima, speaker/ROI diferentes, menus e animações.
- **ADV-04-T02:** Eventos fora de ordem, timestamps iguais, mudança de ramo, save/load, troca de ROM, cancelamento.
- **ADV-04-T03:** Merge/split/undo preserva origem e invalida caches corretos; isolamento por aprendiz.
- **ADV-04-T04:** Playwright edição e timeline; corpus independente com métricas ou NOT_MEASURED.

Para cada caso registre pré-condição, dados/fixture, passos, resultado esperado, resultado real, ambiente, versão e referência de evidência. Adicione casos de regressão para bugs encontrados. Não contabilize skips como passes. Execute quality gates globais proporcionais ao impacto, usando comandos efetivamente existentes.

## 7. Critérios de aceite

- [ ] Reconstruções auditáveis, reversíveis, sem perda de fragmentos e sem mistura entre sessões/ramos.
- [ ] Qualidade medida apenas em corpus rotulado; hipóteses identificáveis na interface.
- [ ] Cada requisito Rxx possui teste/evidência ou bloqueio explícito; nenhuma duplicação de funcionalidades existentes.
- [ ] Arquitetura, segurança, desempenho e dados do usuário preservados.
- [ ] Testes impactados executados e resultados registrados, documentação e matriz atualizadas.

## 8. Entregáveis

- Especificação `docs/advanced/specifications/ADV-04.md` (ou localização equivalente já adotada).
- Relatório `docs/advanced/reports/ADV-04.md` seguindo [MODELO-RELATORIO.md](../MODELO-RELATORIO.md).
- Código, testes e fixtures necessários, evidências locais e atualização da matriz central, sem duplicar documentos de EXP/CON.
- ADR quando houver mudança de arquitetura, dependência crítica, formato persistido, licença ou segurança; pendências manuais e externas com procedimento de validação.

## 9. Instrução final

Execute efetivamente ADV-04, não entregue apenas análise. Preserve alterações locais, não realize commits/push/publicação, não simule evidências e não avance automaticamente para outra fase. Classifique o resultado como CONCLUÍDO, PARCIAL ou BLOQUEADO e apresente os requisitos atendidos, testes, limitações e próxima ação.
