# ADV-07 — Japanese Sentence Graph

**Prompt de implementação para Codex — executar no repositório KotobaBoy.**

## 1. Objetivo e contexto

Apresentar estrutura sintática e relações de frases japonesas com proveniência, alternativas e limites explícitos.

Origem e escopo relacionado: EXP-09; CON-06.

Leia integralmente [REGRAS-GLOBAIS.md](../REGRAS-GLOBAIS.md) antes de alterar arquivos. Este prompt complementa as fases anteriores; faça auditoria real e implemente somente lacunas. Não trate caminhos, contratos ou comandos sugeridos como existentes sem verificação.

## 2. Dependências e preparação

[ADV-06 — Japanese Learning Studio](ADV-06-japanese-learning-studio.md)

Verifique evidências das dependências e seus contratos reais. Uma fase parcial não bloqueia requisitos independentes; documente quais capacidades estão indisponíveis e não crie substitutos fictícios. Antes de editar, registre git status, regras aplicáveis, versões e baseline dos testes impactados. Defina os limites e os critérios de sucesso mensuráveis na especificação SDD.

## 3. Requisitos funcionais e técnicos

### ADV-07-R01

Defina escopo inicial: bunsetsu/chunks, predicado, partículas, modificadores, coordenação, subordinadas e argumentos omitidos; diferencie análise morfológica de sintática.

### ADV-07-R02

Audite tokenizador existente; avalie parser japonês local compatível e licenciado somente se necessário, compare a regras determinísticas. Não apresente heurística como árvore linguística definitiva.

### ADV-07-R03

Modele nós com spans do original, lemma, leitura, POS e relação; arestas com tipo, direção, evidência e incerteza. Suporte múltiplas hipóteses e predicados elípticos sem inventar sujeitos.

### ADV-07-R04

Implemente grafo SVG/DOM acessível ou biblioteca existente, zoom/pan limitados, seleção sincronizada com tokens, legenda, modo linear/tabela alternativo e explicação em português; não dependa apenas de cor.

### ADV-07-R05

Suporte frases compostas, fala informal, pontuação ausente, fragments, menus e falhas de OCR; abstenha quando a análise não for sustentada. Integre ao Study Studio e preserve versões de análise.

### ADV-07-R06

Prepare corpus de análise com referências licenciadas e revisão linguística independente; avalie acerto de relações, cobertura e abstention; não declare precisão global sem dados.

## 4. Arquitetura, contratos e dados

SentenceGraph { textRevision, parserVersion, nodes, edges, alternatives, warnings }, SyntaxNode { span, kind, label, provenance }, SyntaxEdge { from, to, relation, evidence }. Valide spans no Unicode e DAG quando representação exigir; não imponha árvore única para toda construção. Cache por texto/revisão/modelo. Renderize sem bloquear UI, limite número de nós e disponibilize descrição textual.

Mapeie o fluxo de entrada → validação → execução → resultado → persistência/UI e as fronteiras de erro. Defina tipos, estados, invariantes, versionamento, ownership, limites e política de recuperação antes de implementar. Adapte a estrutura à arquitetura real; não introduza classes/crates/diretórios vazios. Quando houver evolução de schema, inclua migration incremental, teste de upgrade, integridade e rollback compatível. Quando houver UI, mantenha HTML/SCSS externos, interfaces em `.model.ts`, ícones existentes, acessibilidade, i18n conforme projeto e estados carregando/vazio/erro/indisponível reais.

## 5. Plano incremental de execução

1. Auditar a implementação e criar a matriz dos requisitos ADV-07-Rxx com referências ao código, testes e fases de origem. Registrar baseline e decisões pendentes.
2. Definir contratos, invariantes e testes de unidade/integração; implementar a menor mudança coerente primeiro. Preservar dados e compatibilidade.
3. Implementar integrações e interface/CLI aplicáveis, incluindo estados de falha, cancelamento, isolamento e persistência. Usar infraestrutura existente.
4. Executar casos de teste específicos abaixo, corrigir regressões e coletar evidências; separar mocks, integração real, QA manual e dados não disponíveis.
5. Atualizar documentação, matriz central, ADRs e instruções dos agentes se necessário. Encerrar com relatório de checkpoint antes da próxima fase.

## 6. Casos de teste e evidências obrigatórias

- **ADV-07-T01:** Fixtures verificadas: 昨日本を読んだ。, modificador nominal, は/が ambíguo, oração relativa, sujeito omitido, texto truncado.
- **ADV-07-T02:** Offsets após correção, nós inválidos/arestas cíclicas quando proibidas, parser indisponível e alternativas.
- **ADV-07-T03:** Corpus rotulado separado: métricas por tipo de relação, sem usar exemplos de calibração para avaliação.
- **ADV-07-T04:** Playwright navegação por teclado, seleção, zoom e alternativa textual, viewport pequeno.

Para cada caso registre pré-condição, dados/fixture, passos, resultado esperado, resultado real, ambiente, versão e referência de evidência. Adicione casos de regressão para bugs encontrados. Não contabilize skips como passes. Execute quality gates globais proporcionais ao impacto, usando comandos efetivamente existentes.

## 7. Critérios de aceite

- [ ] Análise rastreável, não inventa relações definitivas em casos ambíguos; apresenta fallback textual.
- [ ] Corpus e revisão humana registrados ou pendentes, sem alegação de cobertura completa.
- [ ] Cada requisito Rxx possui teste/evidência ou bloqueio explícito; nenhuma duplicação de funcionalidades existentes.
- [ ] Arquitetura, segurança, desempenho e dados do usuário preservados.
- [ ] Testes impactados executados e resultados registrados, documentação e matriz atualizadas.

## 8. Entregáveis

- Especificação `docs/advanced/specifications/ADV-07.md` (ou localização equivalente já adotada).
- Relatório `docs/advanced/reports/ADV-07.md` seguindo [MODELO-RELATORIO.md](../MODELO-RELATORIO.md).
- Código, testes e fixtures necessários, evidências locais e atualização da matriz central, sem duplicar documentos de EXP/CON.
- ADR quando houver mudança de arquitetura, dependência crítica, formato persistido, licença ou segurança; pendências manuais e externas com procedimento de validação.

## 9. Instrução final

Execute efetivamente ADV-07, não entregue apenas análise. Preserve alterações locais, não realize commits/push/publicação, não simule evidências e não avance automaticamente para outra fase. Classifique o resultado como CONCLUÍDO, PARCIAL ou BLOQUEADO e apresente os requisitos atendidos, testes, limitações e próxima ação.
