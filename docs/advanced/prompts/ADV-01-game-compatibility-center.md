# ADV-01 — Game Compatibility Center

**Prompt de implementação para Codex — executar no repositório KotobaBoy.**

## 1. Objetivo e contexto

Expor compatibilidade granular por ROM, revisão, plataforma, versão do core e recursos de aprendizado, sem prometer suporte não testado.

Origem e escopo relacionado: EXP-01/04/14; CON-02/05/10.

Leia integralmente [REGRAS-GLOBAIS.md](../REGRAS-GLOBAIS.md) antes de alterar arquivos. Este prompt complementa as fases anteriores; faça auditoria real e implemente somente lacunas. Não trate caminhos, contratos ou comandos sugeridos como existentes sem verificação.

## 2. Dependências e preparação

[ADV-00 — Project Audit V3](ADV-00-project-audit-v3.md)

Verifique evidências das dependências e seus contratos reais. Uma fase parcial não bloqueia requisitos independentes; documente quais capacidades estão indisponíveis e não crie substitutos fictícios. Antes de editar, registre git status, regras aplicáveis, versões e baseline dos testes impactados. Defina os limites e os critérios de sucesso mensuráveis na especificação SDD.

## 3. Requisitos funcionais e técnicos

### ADV-01-R01

Identifique ROM por SHA-256, plataforma, game code/revisão quando confiáveis; idioma confirmado por evidência, não nome de arquivo. Mantenha aliases/título amigável e resolução de duplicatas.

### ADV-01-R02

Modele capacidades separadas: boot, vídeo, input, áudio PCM, saída audível, saves, rewind, OCR, detecção, memória, tiles, glifos, análise linguística, tradução e performance. Permita VERIFIED/PARTIAL/FAILED/UNKNOWN/UNSUPPORTED com evidência e data.

### ADV-01-R03

Implemente central na biblioteca com filtros por console, compatibilidade, idioma e método de extração, detalhes por jogo, comparação entre revisões e indicação de evidência desatualizada. Não confunda presença de perfil com validação.

### ADV-01-R04

Integre relatórios do Game Scenario Runner e QA via importador local validado; execução manual registrada separadamente. Atualize validade quando core, ABI, perfil ou modelo mudar, sem descartar histórico.

### ADV-01-R05

Permita export/import manifesto local versionado, sem ROM, imagens comerciais ou dados pessoais; catálogos comunitários apenas se autorizados e com integridade, sem serviço fictício.

## 4. Arquitetura, contratos e dados

Contratos: RomIdentity, CapabilityKey, CapabilityObservation { romId, coreVersion, abiVersion, profileRevision, method, result, evidenceRef, observedAt, scope }, CompatibilitySummary derivado. Índices por romId/capability/version. UI usa badges semânticos, detalhes com proveniência e botão para rodar diagnóstico local autorizado. Não use média única para ocultar falhas críticas. IPC para consulta paginada e importação validada; sem caminhos absolutos em export.

Mapeie o fluxo de entrada → validação → execução → resultado → persistência/UI e as fronteiras de erro. Defina tipos, estados, invariantes, versionamento, ownership, limites e política de recuperação antes de implementar. Adapte a estrutura à arquitetura real; não introduza classes/crates/diretórios vazios. Quando houver evolução de schema, inclua migration incremental, teste de upgrade, integridade e rollback compatível. Quando houver UI, mantenha HTML/SCSS externos, interfaces em `.model.ts`, ícones existentes, acessibilidade, i18n conforme projeto e estados carregando/vazio/erro/indisponível reais.

## 5. Plano incremental de execução

1. Auditar a implementação e criar a matriz dos requisitos ADV-01-Rxx com referências ao código, testes e fases de origem. Registrar baseline e decisões pendentes.
2. Definir contratos, invariantes e testes de unidade/integração; implementar a menor mudança coerente primeiro. Preservar dados e compatibilidade.
3. Implementar integrações e interface/CLI aplicáveis, incluindo estados de falha, cancelamento, isolamento e persistência. Usar infraestrutura existente.
4. Executar casos de teste específicos abaixo, corrigir regressões e coletar evidências; separar mocks, integração real, QA manual e dados não disponíveis.
5. Atualizar documentação, matriz central, ADRs e instruções dos agentes se necessário. Encerrar com relatório de checkpoint antes da próxima fase.

## 6. Casos de teste e evidências obrigatórias

- **ADV-01-T01:** ROMs de mesmo nome com hashes distintos, revisão diferente e região desconhecida.
- **ADV-01-T02:** Atualização do core invalida evidência relevante sem apagar histórico; testes de isolamento por perfil.
- **ADV-01-T03:** Importação malformada, IDs desconhecidos, evidência ausente, duplicidade e reimport idempotente.
- **ADV-01-T04:** Playwright biblioteca/central vazia, filtros, detalhes e teclado; desktop homebrew com resultado real.

Para cada caso registre pré-condição, dados/fixture, passos, resultado esperado, resultado real, ambiente, versão e referência de evidência. Adicione casos de regressão para bugs encontrados. Não contabilize skips como passes. Execute quality gates globais proporcionais ao impacto, usando comandos efetivamente existentes.

## 7. Critérios de aceite

- [ ] Capacidades e evidências consultáveis por identidade real, histórico preservado.
- [ ] Nenhum resultado UNKNOWN/PCM-only apresentado como compatibilidade plena ou áudio audível.
- [ ] Cada requisito Rxx possui teste/evidência ou bloqueio explícito; nenhuma duplicação de funcionalidades existentes.
- [ ] Arquitetura, segurança, desempenho e dados do usuário preservados.
- [ ] Testes impactados executados e resultados registrados, documentação e matriz atualizadas.

## 8. Entregáveis

- Especificação `docs/advanced/specifications/ADV-01.md` (ou localização equivalente já adotada).
- Relatório `docs/advanced/reports/ADV-01.md` seguindo [MODELO-RELATORIO.md](../MODELO-RELATORIO.md).
- Código, testes e fixtures necessários, evidências locais e atualização da matriz central, sem duplicar documentos de EXP/CON.
- ADR quando houver mudança de arquitetura, dependência crítica, formato persistido, licença ou segurança; pendências manuais e externas com procedimento de validação.

## 9. Instrução final

Execute efetivamente ADV-01, não entregue apenas análise. Preserve alterações locais, não realize commits/push/publicação, não simule evidências e não avance automaticamente para outra fase. Classifique o resultado como CONCLUÍDO, PARCIAL ou BLOQUEADO e apresente os requisitos atendidos, testes, limitações e próxima ação.
