# ADV-02 — Hybrid Extraction Engine V2

**Prompt de implementação para Codex — executar no repositório KotobaBoy.**

## 1. Objetivo e contexto

Unificar OCR, memória, tiles, glifos e hooks seguros em um pipeline com resolução baseada em capacidades e evidência, preservando responsividade.

Origem e escopo relacionado: EXP-02/03/04/16; CON-04/05; KB-RUNTIME-01.

Leia integralmente [REGRAS-GLOBAIS.md](../REGRAS-GLOBAIS.md) antes de alterar arquivos. Este prompt complementa as fases anteriores; faça auditoria real e implemente somente lacunas. Não trate caminhos, contratos ou comandos sugeridos como existentes sem verificação.

## 2. Dependências e preparação

[ADV-00 — Project Audit V3](ADV-00-project-audit-v3.md); [ADV-01 — Game Compatibility Center](ADV-01-game-compatibility-center.md)

Verifique evidências das dependências e seus contratos reais. Uma fase parcial não bloqueia requisitos independentes; documente quais capacidades estão indisponíveis e não crie substitutos fictícios. Antes de editar, registre git status, regras aplicáveis, versões e baseline dos testes impactados. Defina os limites e os critérios de sucesso mensuráveis na especificação SDD.

## 3. Requisitos funcionais e técnicos

### ADV-02-R01

Audite shim ABI real (v4 reportado), domínios de memória e métodos existentes. Defina snapshots coerentes no limite de frame, somente leitura, bounds e identificadores; GB/GBC e GBA têm layouts distintos.

### ADV-02-R02

Implemente decoders testáveis para tiles/tilemaps, sprites/OAM e paletas segundo modo gráfico real; inclua bpp, banking, flip, prioridade e transparência quando suportados; retorne UNSUPPORTED quando modo desconhecido. Não confunda camada gráfica com texto.

### ADV-02-R03

Implemente perfis declarativos de memória e character tables, limites, terminadores, controles, encoding e ROM hash/revisão. Text hooks apenas quando mecanismos reais do core suportarem; sem execução arbitrária. Documente descoberta de offsets com evidência.

### ADV-02-R04

Crie contrato comum de candidatos: texto bruto, normalizado, ROI, método, proveniência, sessão/frame, versão, qualidade observada, limitações. Selecione por perfil e capacidade; fallback OCR, comparação de divergências e correção manual, sem misturar scores incomparáveis.

### ADV-02-R05

Integre múltiplas regiões, estabilidade de diálogo, deduplicação, máscaras, fila limitada, cache versionado, cancelamento e descarte de resultados antigos. Preserve snapshots originais; alterações no overlay não afetam extração.

### ADV-02-R06

Exponha painel de diagnóstico e Developer Studio com Tile/Sprite/Palette Viewer, inspeção por pixel e perfis; evidencie dados reais. Integre OCR Lab e fixture runner. Suporte inicial a FireRed local somente se idioma/revisão confirmados e perfil comprovado.

## 4. Arquitetura, contratos e dados

ExtractionRequest { sessionId, romIdentity, frameId, regions, strategy, profileVersion }, ExtractionCandidate { method, raw, normalized, spans, sourceRef, qualityKind, qualityValue?, warnings }, ExtractionResolution { candidates, chosenId?, rationale, fallbackReason }. Rust contracts independentes dos adapters; core produz snapshots limitados, worker decodifica fora do loop. Persistência da proveniência e correção com revisão; cache por hash/ROI/método/config. Evite auto-seleção se evidência divergente sem regra confiável. ADR para ABI somente se necessário; preserve versão anterior ou migração coordenada. Integre viewers por adapters existentes sem duplicar leitura de memória.

Mapeie o fluxo de entrada → validação → execução → resultado → persistência/UI e as fronteiras de erro. Defina tipos, estados, invariantes, versionamento, ownership, limites e política de recuperação antes de implementar. Adapte a estrutura à arquitetura real; não introduza classes/crates/diretórios vazios. Quando houver evolução de schema, inclua migration incremental, teste de upgrade, integridade e rollback compatível. Quando houver UI, mantenha HTML/SCSS externos, interfaces em `.model.ts`, ícones existentes, acessibilidade, i18n conforme projeto e estados carregando/vazio/erro/indisponível reais.

## 5. Plano incremental de execução

1. Auditar a implementação e criar a matriz dos requisitos ADV-02-Rxx com referências ao código, testes e fases de origem. Registrar baseline e decisões pendentes.
2. Definir contratos, invariantes e testes de unidade/integração; implementar a menor mudança coerente primeiro. Preservar dados e compatibilidade.
3. Implementar integrações e interface/CLI aplicáveis, incluindo estados de falha, cancelamento, isolamento e persistência. Usar infraestrutura existente.
4. Executar casos de teste específicos abaixo, corrigir regressões e coletar evidências; separar mocks, integração real, QA manual e dados não disponíveis.
5. Atualizar documentação, matriz central, ADRs e instruções dos agentes se necessário. Encerrar com relatório de checkpoint antes da próxima fase.

## 6. Casos de teste e evidências obrigatórias

- **ADV-02-T01:** Fixtures sintéticas com bytes/paletas esperados, limites, modo inválido, flips e terminadores; testes GB/GBC/GBA por capacidade.
- **ADV-02-T02:** Perfil com hash incorreto rejeitado, fallback quando método indisponível, conflito sem confiança falsa.
- **ADV-02-T03:** OCR real em frame autorizado, mudança de sessão durante extração, cancelamento e fila cheia; teste de concorrência com áudio/vídeo.
- **ADV-02-T04:** Benchmark CER e latência por método em holdout autorizado; sem ground truth, só valide pipeline.
- **ADV-02-T05:** Playwright viewers e painel de método; desktop homebrew e FireRed opt-in se aplicável.

Para cada caso registre pré-condição, dados/fixture, passos, resultado esperado, resultado real, ambiente, versão e referência de evidência. Adicione casos de regressão para bugs encontrados. Não contabilize skips como passes. Execute quality gates globais proporcionais ao impacto, usando comandos efetivamente existentes.

## 7. Critérios de aceite

- [ ] Pelo menos OCR real e métodos nativos comprovados por fixtures, sem placeholders apresentados como suporte.
- [ ] Pipeline não bloqueante, proveniência por candidato, fallback seguro e comparação mensurável ou bloqueio explícito de corpus.
- [ ] Métodos sem suporte permanecem desabilitados; nenhum offset presumido.
- [ ] Cada requisito Rxx possui teste/evidência ou bloqueio explícito; nenhuma duplicação de funcionalidades existentes.
- [ ] Arquitetura, segurança, desempenho e dados do usuário preservados.
- [ ] Testes impactados executados e resultados registrados, documentação e matriz atualizadas.

## 8. Entregáveis

- Especificação `docs/advanced/specifications/ADV-02.md` (ou localização equivalente já adotada).
- Relatório `docs/advanced/reports/ADV-02.md` seguindo [MODELO-RELATORIO.md](../MODELO-RELATORIO.md).
- Código, testes e fixtures necessários, evidências locais e atualização da matriz central, sem duplicar documentos de EXP/CON.
- ADR quando houver mudança de arquitetura, dependência crítica, formato persistido, licença ou segurança; pendências manuais e externas com procedimento de validação.

## 9. Instrução final

Execute efetivamente ADV-02, não entregue apenas análise. Preserve alterações locais, não realize commits/push/publicação, não simule evidências e não avance automaticamente para outra fase. Classifique o resultado como CONCLUÍDO, PARCIAL ou BLOQUEADO e apresente os requisitos atendidos, testes, limitações e próxima ação.
