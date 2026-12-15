# ADV-03 — Game Font Studio

**Prompt de implementação para Codex — executar no repositório KotobaBoy.**

## 1. Objetivo e contexto

Criar um catálogo de fontes e glifos por jogo para reconhecimento especializado, com correção humana e avaliação independente.

Origem e escopo relacionado: EXP-03/04; CON-04/05.

Leia integralmente [REGRAS-GLOBAIS.md](../REGRAS-GLOBAIS.md) antes de alterar arquivos. Este prompt complementa as fases anteriores; faça auditoria real e implemente somente lacunas. Não trate caminhos, contratos ou comandos sugeridos como existentes sem verificação.

## 2. Dependências e preparação

[ADV-02 — Hybrid Extraction Engine V2](ADV-02-hybrid-extraction-engine-v2.md)

Verifique evidências das dependências e seus contratos reais. Uma fase parcial não bloqueia requisitos independentes; documente quais capacidades estão indisponíveis e não crie substitutos fictícios. Antes de editar, registre git status, regras aplicáveis, versões e baseline dos testes impactados. Defina os limites e os critérios de sucesso mensuráveis na especificação SDD.

## 3. Requisitos funcionais e técnicos

### ADV-03-R01

Modele fontes por ROM/revisão, dimensão, bit depth, layout, paleta e revisão do atlas; importe recortes/tiles autorizados, preserve origem e licenças. Não use caracteres Unicode renderizados como substitutos de glifos extraídos.

### ADV-03-R02

Implemente editor de atlas, seleção ROI, segmentação de células, zoom nearest-neighbor, comparação de glifos, marcação desconhecido/ambíguo, correção e histórico. Trate dakuten, handakuten, kana pequeno, pontuação e largura variável.

### ADV-03-R03

Implemente matching por fingerprint/template e distância validada; limiar calibrado fora do holdout, opção de abstention e top candidatos. Considere múltiplas variantes por caractere e fontes incompatíveis; não retreine modelo automaticamente.

### ADV-03-R04

Implemente char table export/import versionado, validação de mapeamento e round-trip, conflitos, rollback e revisão humana. Proteja contra arquivos maliciosos e catálogos sem licença.

### ADV-03-R05

Integre ao resolver ADV-02, OCR Lab e perfis; uma correção gera versão nova, não sobrescreve históricos. Recalcule apenas resultados explicitamente selecionados.

### ADV-03-R06

Crie painéis de cobertura (caracteres confirmados/ambíguos/desconhecidos), CER, exact match, falsos matches, latência e comparação com OCR; dados sem rótulos não entram em métricas de precisão.

## 4. Arquitetura, contratos e dados

FontProfile, GlyphSample { source, rect, bitmapHash, label?, reviewState, split, revision }, GlyphMatch { candidates, distanceMetric, thresholdVersion, abstained }, CharacterMapping. Armazene mídia em diretório controlado com hash e referências SQLite; GC só de derivados sem referências. Splits agrupados por fonte/jogo/sequência para evitar leakage. Pipeline de leitura usa versão imutável por job; preview e calibração não modificam runtime até confirmação.

Mapeie o fluxo de entrada → validação → execução → resultado → persistência/UI e as fronteiras de erro. Defina tipos, estados, invariantes, versionamento, ownership, limites e política de recuperação antes de implementar. Adapte a estrutura à arquitetura real; não introduza classes/crates/diretórios vazios. Quando houver evolução de schema, inclua migration incremental, teste de upgrade, integridade e rollback compatível. Quando houver UI, mantenha HTML/SCSS externos, interfaces em `.model.ts`, ícones existentes, acessibilidade, i18n conforme projeto e estados carregando/vazio/erro/indisponível reais.

## 5. Plano incremental de execução

1. Auditar a implementação e criar a matriz dos requisitos ADV-03-Rxx com referências ao código, testes e fases de origem. Registrar baseline e decisões pendentes.
2. Definir contratos, invariantes e testes de unidade/integração; implementar a menor mudança coerente primeiro. Preservar dados e compatibilidade.
3. Implementar integrações e interface/CLI aplicáveis, incluindo estados de falha, cancelamento, isolamento e persistência. Usar infraestrutura existente.
4. Executar casos de teste específicos abaixo, corrigir regressões e coletar evidências; separar mocks, integração real, QA manual e dados não disponíveis.
5. Atualizar documentação, matriz central, ADRs e instruções dos agentes se necessário. Encerrar com relatório de checkpoint antes da próxima fase.

## 6. Casos de teste e evidências obrigatórias

- **ADV-03-T01:** Fixtures com glifos distintos e semelhantes (未/末, か/が, kana pequeno), recorte fora de bounds, imagem corrompida.
- **ADV-03-T02:** Match exato, ambíguo, desconhecido, limiar, mudança de fonte, rollback e import/export.
- **ADV-03-T03:** Avalie holdout autorizado com baseline OCR e matching; documente CER e taxa de abstention.
- **ADV-03-T04:** Playwright edição, revisão, keyboard, zoom e export; desktop integração do adapter real.

Para cada caso registre pré-condição, dados/fixture, passos, resultado esperado, resultado real, ambiente, versão e referência de evidência. Adicione casos de regressão para bugs encontrados. Não contabilize skips como passes. Execute quality gates globais proporcionais ao impacto, usando comandos efetivamente existentes.

## 7. Critérios de aceite

- [ ] Glifos reais ou sintéticos claramente rotulados, revisão rastreável, catálogo versionado.
- [ ] Reconhecimento testado independentemente; sem alegação de melhoria geral sem corpus suficiente.
- [ ] Cada requisito Rxx possui teste/evidência ou bloqueio explícito; nenhuma duplicação de funcionalidades existentes.
- [ ] Arquitetura, segurança, desempenho e dados do usuário preservados.
- [ ] Testes impactados executados e resultados registrados, documentação e matriz atualizadas.

## 8. Entregáveis

- Especificação `docs/advanced/specifications/ADV-03.md` (ou localização equivalente já adotada).
- Relatório `docs/advanced/reports/ADV-03.md` seguindo [MODELO-RELATORIO.md](../MODELO-RELATORIO.md).
- Código, testes e fixtures necessários, evidências locais e atualização da matriz central, sem duplicar documentos de EXP/CON.
- ADR quando houver mudança de arquitetura, dependência crítica, formato persistido, licença ou segurança; pendências manuais e externas com procedimento de validação.

## 9. Instrução final

Execute efetivamente ADV-03, não entregue apenas análise. Preserve alterações locais, não realize commits/push/publicação, não simule evidências e não avance automaticamente para outra fase. Classifique o resultado como CONCLUÍDO, PARCIAL ou BLOQUEADO e apresente os requisitos atendidos, testes, limitações e próxima ação.
