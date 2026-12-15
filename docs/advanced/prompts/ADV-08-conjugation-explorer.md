# ADV-08 — Conjugation Explorer

**Prompt de implementação para Codex — executar no repositório KotobaBoy.**

## 1. Objetivo e contexto

Explicar e gerar conjugações japonesas verificáveis e exercícios a partir de verbos/adjetivos encontrados nos jogos.

Origem e escopo relacionado: EXP-09/12; CON-06/08.

Leia integralmente [REGRAS-GLOBAIS.md](../REGRAS-GLOBAIS.md) antes de alterar arquivos. Este prompt complementa as fases anteriores; faça auditoria real e implemente somente lacunas. Não trate caminhos, contratos ou comandos sugeridos como existentes sem verificação.

## 2. Dependências e preparação

[ADV-06 — Japanese Learning Studio](ADV-06-japanese-learning-studio.md)

Verifique evidências das dependências e seus contratos reais. Uma fase parcial não bloqueia requisitos independentes; documente quais capacidades estão indisponíveis e não crie substitutos fictícios. Antes de editar, registre git status, regras aplicáveis, versões e baseline dos testes impactados. Defina os limites e os critérios de sucesso mensuráveis na especificação SDD.

## 3. Requisitos funcionais e técnicos

### ADV-08-R01

Audite lematização e classes verbais atuais; modele godan por terminação, ichidan, suru/kuru e irregularidades (行く, ある, formas honoríficas conforme dados). Não determine classe só pela terminação る.

### ADV-08-R02

Implemente formas dicionário, polida, negativa, passado, て, た, potencial, passiva, causativa, causativa-passiva, volitiva, imperativa, condicional ば/たら, desejo e construções aspectuais; distinga flexão de construção auxiliar e registre exceções.

### ADV-08-R03

Adicione adjetivos い/な e copula se suportados; explique contrações e formas ambíguas (食べられる potencial/passiva conforme contexto), variações de registro e restrições; não gere forma sem classe confirmada.

### ADV-08-R04

Implemente rastreamento da forma observada até lemma e passos de transformação com alternativas; compare com dicionário e contexto. Exponha explicações em português, exemplos próprios/revisados, leitura e proveniência.

### ADV-08-R05

UI com busca, filtros por tipo de forma, comparação de duas formas, tabelas e exercícios de reconhecimento/produção a partir do vocabulário encontrado; cartões e rubricas versionadas. Não trate toda resposta diferente como erro se variante válida.

### ADV-08-R06

Prepare regras declarativas versionadas, revisão humana, corpus independente de flexões e classificação estimada JLPT somente com fonte real.

## 4. Arquitetura, contratos e dados

LexemeRef, InflectionRequest { lemma, conjugationClass, targetFeatures }, InflectionVariant { surface, reading?, steps, register, ruleId, warnings }, DeinflectionCandidate. Motor puro Rust ou NLP existente, sem LLM obrigatório; regras versionadas, validação de classe e teste round-trip para formas não ambíguas. UI chama adapter tipado; cache por versão.

Mapeie o fluxo de entrada → validação → execução → resultado → persistência/UI e as fronteiras de erro. Defina tipos, estados, invariantes, versionamento, ownership, limites e política de recuperação antes de implementar. Adapte a estrutura à arquitetura real; não introduza classes/crates/diretórios vazios. Quando houver evolução de schema, inclua migration incremental, teste de upgrade, integridade e rollback compatível. Quando houver UI, mantenha HTML/SCSS externos, interfaces em `.model.ts`, ícones existentes, acessibilidade, i18n conforme projeto e estados carregando/vazio/erro/indisponível reais.

## 5. Plano incremental de execução

1. Auditar a implementação e criar a matriz dos requisitos ADV-08-Rxx com referências ao código, testes e fases de origem. Registrar baseline e decisões pendentes.
2. Definir contratos, invariantes e testes de unidade/integração; implementar a menor mudança coerente primeiro. Preservar dados e compatibilidade.
3. Implementar integrações e interface/CLI aplicáveis, incluindo estados de falha, cancelamento, isolamento e persistência. Usar infraestrutura existente.
4. Executar casos de teste específicos abaixo, corrigir regressões e coletar evidências; separar mocks, integração real, QA manual e dados não disponíveis.
5. Atualizar documentação, matriz central, ADRs e instruções dos agentes se necessário. Encerrar com relatório de checkpoint antes da próxima fase.

## 6. Casos de teste e evidências obrigatórias

- **ADV-08-T01:** Golden cases: 書く→書いて, 行く→行って, 食べる→食べない, する→した, 来る→来ない (leitura), ある→ない, 高い→高くない.
- **ADV-08-T02:** Potencial/passiva coincidentes, verbos る ambíguos, entradas inválidas e flexões não suportadas.
- **ADV-08-T03:** Testes de regras, round-trip, variantes aceitas e exercícios com relógio controlado; corpus independente.
- **ADV-08-T04:** Playwright pesquisa, comparação, criação de exercício/cartão e navegação pelo token selecionado.

Para cada caso registre pré-condição, dados/fixture, passos, resultado esperado, resultado real, ambiente, versão e referência de evidência. Adicione casos de regressão para bugs encontrados. Não contabilize skips como passes. Execute quality gates globais proporcionais ao impacto, usando comandos efetivamente existentes.

## 7. Critérios de aceite

- [ ] Regras verificáveis e versionadas com exceções; classificação desconhecida não produz resposta falsa.
- [ ] Exercícios integram aprendizado existente, sem duplicar motor SRS; revisão humana não simulada.
- [ ] Cada requisito Rxx possui teste/evidência ou bloqueio explícito; nenhuma duplicação de funcionalidades existentes.
- [ ] Arquitetura, segurança, desempenho e dados do usuário preservados.
- [ ] Testes impactados executados e resultados registrados, documentação e matriz atualizadas.

## 8. Entregáveis

- Especificação `docs/advanced/specifications/ADV-08.md` (ou localização equivalente já adotada).
- Relatório `docs/advanced/reports/ADV-08.md` seguindo [MODELO-RELATORIO.md](../MODELO-RELATORIO.md).
- Código, testes e fixtures necessários, evidências locais e atualização da matriz central, sem duplicar documentos de EXP/CON.
- ADR quando houver mudança de arquitetura, dependência crítica, formato persistido, licença ou segurança; pendências manuais e externas com procedimento de validação.

## 9. Instrução final

Execute efetivamente ADV-08, não entregue apenas análise. Preserve alterações locais, não realize commits/push/publicação, não simule evidências e não avance automaticamente para outra fase. Classifique o resultado como CONCLUÍDO, PARCIAL ou BLOQUEADO e apresente os requisitos atendidos, testes, limitações e próxima ação.
