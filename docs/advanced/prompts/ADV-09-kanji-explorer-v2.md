# ADV-09 — Kanji Explorer V2

**Prompt de implementação para Codex — executar no repositório KotobaBoy.**

## 1. Objetivo e contexto

Conectar kanji, componentes, radicais, leituras, traços e ocorrências reais em jogos ao estudo individual.

Origem e escopo relacionado: EXP-09/12A/14; CON-06/08.

Leia integralmente [REGRAS-GLOBAIS.md](../REGRAS-GLOBAIS.md) antes de alterar arquivos. Este prompt complementa as fases anteriores; faça auditoria real e implemente somente lacunas. Não trate caminhos, contratos ou comandos sugeridos como existentes sem verificação.

## 2. Dependências e preparação

[ADV-06 — Japanese Learning Studio](ADV-06-japanese-learning-studio.md)

Verifique evidências das dependências e seus contratos reais. Uma fase parcial não bloqueia requisitos independentes; documente quais capacidades estão indisponíveis e não crie substitutos fictícios. Antes de editar, registre git status, regras aplicáveis, versões e baseline dos testes impactados. Defina os limites e os critérios de sucesso mensuráveis na especificação SDD.

## 3. Requisitos funcionais e técnicos

### ADV-09-R01

Audite KANJIDIC2, KanjiVG e bases existentes; confirme licenças, versões, cobertura e atribuição de cada dataset. Diferencie radical de componentes e leituras de kanji de leituras de palavras.

### ADV-09-R02

Implemente pesquisa por caractere, leitura, significado, radical, componentes e número de traços; suporte variantes Unicode e formas ausentes, sem normalizar ideogramas distintos de maneira destrutiva.

### ADV-09-R03

Detalhe on/kun, significados com idioma/fallback, traços, componentes, compostos reais e ocorrências observadas com fonte. Indique JLPT estimado quando houver proveniência, não use nível do kanji como nível da palavra.

### ADV-09-R04

Integre diagrama/animação de traços local, controles passo a passo, redução de movimento, treino de escrita existente, mouse/caneta/toque e export opt-in SVG/PNG. Não avalie caligrafia profissional automaticamente.

### ADV-09-R05

Permita adicionar kanji/palavras ao estudo, criar cartão com mídia autorizada, consultar histórico e retornar ao diálogo; preserve métricas por aprendiz e jogo.

### ADV-09-R06

Otimize índices e paginação; imports idempotentes e versionados, valide XML/SVG não confiável, sem scripts, referências remotas ou entidades externas.

### ADV-09-R07

Calibre avaliação de traços com amostras revisadas, registre tolerâncias e versões, preserve SVG original e avaliação histórica. Teste criação de cartão e exportação sem scripts ativos; QA físico de caneta/toque continua manual quando indisponível.

## 4. Arquitetura, contratos e dados

KanjiEntry, RadicalRef, ComponentRef, ReadingRef, StrokeAssetRef, KanjiOccurrence { sourceId, span, tokenId, learnerId }, KanjiStudySummary. Reutilize dicionário e treino existentes; armazenamento de dados fonte separado de evidência de aprendizagem. Query por Unicode code point e identidade de entrada; renderização SVG sanitizada. Cache invalidado por dataset.

Mapeie o fluxo de entrada → validação → execução → resultado → persistência/UI e as fronteiras de erro. Defina tipos, estados, invariantes, versionamento, ownership, limites e política de recuperação antes de implementar. Adapte a estrutura à arquitetura real; não introduza classes/crates/diretórios vazios. Quando houver evolução de schema, inclua migration incremental, teste de upgrade, integridade e rollback compatível. Quando houver UI, mantenha HTML/SCSS externos, interfaces em `.model.ts`, ícones existentes, acessibilidade, i18n conforme projeto e estados carregando/vazio/erro/indisponível reais.

## 5. Plano incremental de execução

1. Auditar a implementação e criar a matriz dos requisitos ADV-09-Rxx com referências ao código, testes e fases de origem. Registrar baseline e decisões pendentes.
2. Definir contratos, invariantes e testes de unidade/integração; implementar a menor mudança coerente primeiro. Preservar dados e compatibilidade.
3. Implementar integrações e interface/CLI aplicáveis, incluindo estados de falha, cancelamento, isolamento e persistência. Usar infraestrutura existente.
4. Executar casos de teste específicos abaixo, corrigir regressões e coletar evidências; separar mocks, integração real, QA manual e dados não disponíveis.
5. Atualizar documentação, matriz central, ADRs e instruções dos agentes se necessário. Encerrar com relatório de checkpoint antes da próxima fase.

## 6. Casos de teste e evidências obrigatórias

- **ADV-09-T01:** Kanji 旅 e outros casos de múltiplas leituras, radical vs componente, sem dados de traços, variante e caracteres suplementares.
- **ADV-09-T02:** Import duplicado, dataset inválido, SVG ativo rejeitado, fonte de significado ausente e fallback.
- **ADV-09-T03:** Ocorrências isoladas por aprendiz, navegação de volta ao diálogo, export e cartão.
- **ADV-09-T04:** Playwright pesquisa, animação com reduced-motion, teclado, treino sintético; QA físico e humano separado.

Para cada caso registre pré-condição, dados/fixture, passos, resultado esperado, resultado real, ambiente, versão e referência de evidência. Adicione casos de regressão para bugs encontrados. Não contabilize skips como passes. Execute quality gates globais proporcionais ao impacto, usando comandos efetivamente existentes.

## 7. Critérios de aceite

- [ ] Dados reais com licença/proveniência e estado desconhecido honesto; não duplica Kanji training.
- [ ] Ocorrências e estudo rastreáveis; traços e export funcionais quando dados disponíveis.
- [ ] Cada requisito Rxx possui teste/evidência ou bloqueio explícito; nenhuma duplicação de funcionalidades existentes.
- [ ] Arquitetura, segurança, desempenho e dados do usuário preservados.
- [ ] Testes impactados executados e resultados registrados, documentação e matriz atualizadas.

## 8. Entregáveis

- Especificação `docs/advanced/specifications/ADV-09.md` (ou localização equivalente já adotada).
- Relatório `docs/advanced/reports/ADV-09.md` seguindo [MODELO-RELATORIO.md](../MODELO-RELATORIO.md).
- Código, testes e fixtures necessários, evidências locais e atualização da matriz central, sem duplicar documentos de EXP/CON.
- ADR quando houver mudança de arquitetura, dependência crítica, formato persistido, licença ou segurança; pendências manuais e externas com procedimento de validação.

## 9. Instrução final

Execute efetivamente ADV-09, não entregue apenas análise. Preserve alterações locais, não realize commits/push/publicação, não simule evidências e não avance automaticamente para outra fase. Classifique o resultado como CONCLUÍDO, PARCIAL ou BLOQUEADO e apresente os requisitos atendidos, testes, limitações e próxima ação.
