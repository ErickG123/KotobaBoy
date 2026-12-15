# ADV-23 — Final Consolidation e preparação de release

**Prompt de implementação para Codex — executar no repositório KotobaBoy.**

## 1. Objetivo e contexto

Consolidar documentação, pendências, artefatos e decisão de prontidão sem publicar release ou suprimir gates.

Origem e escopo relacionado: EXP-23; CON-18/19.

Leia integralmente [REGRAS-GLOBAIS.md](../REGRAS-GLOBAIS.md) antes de alterar arquivos. Este prompt complementa as fases anteriores; faça auditoria real e implemente somente lacunas. Não trate caminhos, contratos ou comandos sugeridos como existentes sem verificação.

## 2. Dependências e preparação

[ADV-18 — Quality Center](ADV-18-quality-center.md); [ADV-19 — Setup, Component and Update Center](ADV-19-setup-update-center.md); [ADV-20 — Architecture Review V3](ADV-20-architecture-review-v3.md); [ADV-21 — Performance V3 e profiling](ADV-21-performance-v3.md); [ADV-22 — Integration QA e gameplay real](ADV-22-integration-qa.md)

Verifique evidências das dependências e seus contratos reais. Uma fase parcial não bloqueia requisitos independentes; documente quais capacidades estão indisponíveis e não crie substitutos fictícios. Antes de editar, registre git status, regras aplicáveis, versões e baseline dos testes impactados. Defina os limites e os critérios de sucesso mensuráveis na especificação SDD.

## 3. Requisitos funcionais e técnicos

### ADV-23-R01

Audite todas as fases ADV-00…22 e EXP/CON, verifique evidências atuais, versões, paths, requisitos pendentes e impacto dos bloqueios. Preserve estados PARTIAL/BLOCKED e histórico; não declare conclusão com base em quantidade de testes.

### ADV-23-R02

Atualize README, manual de instalação/uso, guia de estudo, perfis/OCR, troubleshooting, acessibilidade, privacidade, backup/restore, compatibilidade, docs de arquitetura/ADR, developer setup, CLI/QA e matriz de rastreabilidade. Documente limitações reais e dados estimados.

### ADV-23-R03

Consolide SBOM e inventário de licenças de runtime, dependências nativas, encoder, dados, fontes, vozes, modelos, assets e notices; registre origem, versões, hashes e obrigações. Revisão legal por responsável competente quando necessária; não interprete GPL como proibição comercial automática nem suponha que IPC elimina obrigações.

### ADV-23-R04

Revise build reproduzível em Windows limpo, instalador, checksums, configuração de produção, CSP, CDP desabilitado, secrets ausentes, componentes assinados, runtime OCR, instalação limpa, upgrade, desinstalação e recuperação. Compare artefatos por build ID; não afirme reprodutibilidade binária sem comprovação.

### ADV-23-R05

Prepare release notes, changelog, lista de capacidades verificadas e known issues, versão candidata conforme convenções. Preserve gate de assinatura de código real; não compre certificado, simule assinatura, publique tag ou release. Separe capacidade experimental somente mediante aprovação explícita de escopo.

### ADV-23-R06

Gere parecer GO/NO-GO com gates obrigatórios, evidências, pendências, risco, ações e responsáveis por tipo. Caso gates manuais, legais, assinatura ou CI remoto faltem, decisão NO-GO/PARCIAL. Proponha plano de continuidade sem reiniciar funcionalidades já verificadas.

### ADV-23-R07

Plugins externos e novos consoles permanecem sob CON-16/17: apenas POC isolada e avaliação de licenças/ABI/fixtures autorizadas, com sandbox, mediação de host, limites e revogação verificáveis para executáveis. Não habilite suporte comercial ou distribuir firmware sem aprovação. Se o operador aprovar escopo separado, registre ADR e release gate correspondente; não remova requisitos silenciosamente.

## 4. Arquitetura, contratos e dados

ReleaseCandidate { revision, versionProposal, artifactRefs, sbomRef, licenseReview, gates, decision, rationale }. Quality Center gera status a partir de evidências; revisão manual independente para aprovação. Release Doctor valida pré-requisitos e gera relatório local. Verificação de integridade, manifests e trust policy; sem distribuição de ROMs/BIOS/firmware ou corpus comercial. Retome governança e atualize matriz única.

Mapeie o fluxo de entrada → validação → execução → resultado → persistência/UI e as fronteiras de erro. Defina tipos, estados, invariantes, versionamento, ownership, limites e política de recuperação antes de implementar. Adapte a estrutura à arquitetura real; não introduza classes/crates/diretórios vazios. Quando houver evolução de schema, inclua migration incremental, teste de upgrade, integridade e rollback compatível. Quando houver UI, mantenha HTML/SCSS externos, interfaces em `.model.ts`, ícones existentes, acessibilidade, i18n conforme projeto e estados carregando/vazio/erro/indisponível reais.

## 5. Plano incremental de execução

1. Auditar a implementação e criar a matriz dos requisitos ADV-23-Rxx com referências ao código, testes e fases de origem. Registrar baseline e decisões pendentes.
2. Definir contratos, invariantes e testes de unidade/integração; implementar a menor mudança coerente primeiro. Preservar dados e compatibilidade.
3. Implementar integrações e interface/CLI aplicáveis, incluindo estados de falha, cancelamento, isolamento e persistência. Usar infraestrutura existente.
4. Executar casos de teste específicos abaixo, corrigir regressões e coletar evidências; separar mocks, integração real, QA manual e dados não disponíveis.
5. Atualizar documentação, matriz central, ADRs e instruções dos agentes se necessário. Encerrar com relatório de checkpoint antes da próxima fase.

## 6. Casos de teste e evidências obrigatórias

- **ADV-23-T01:** Validador de documentação, links, comandos e status; artefato ausente, assinatura inválida, gate manual faltante e revision mismatch causam NO-GO.
- **ADV-23-T02:** Smoke da versão empacotada, instalação/upgrade com fixtures isoladas, preservação de dados e rollback, quando viável.
- **ADV-23-T03:** Verificação de secrets/debug/test mocks, SBOM e notices, hashes e licenças registradas.
- **ADV-23-T04:** Execute suites finais aplicáveis e registre resultados reais do CI remoto apenas quando autorizado e executado.

Para cada caso registre pré-condição, dados/fixture, passos, resultado esperado, resultado real, ambiente, versão e referência de evidência. Adicione casos de regressão para bugs encontrados. Não contabilize skips como passes. Execute quality gates globais proporcionais ao impacto, usando comandos efetivamente existentes.

## 7. Critérios de aceite

- [ ] Documentação e matriz coerentes, relatório GO/NO-GO auditável com pendências remanescentes.
- [ ] Release permanece bloqueada até gates obrigatórios e aprovação explícita; nenhuma publicação automática.
- [ ] Cada requisito Rxx possui teste/evidência ou bloqueio explícito; nenhuma duplicação de funcionalidades existentes.
- [ ] Arquitetura, segurança, desempenho e dados do usuário preservados.
- [ ] Testes impactados executados e resultados registrados, documentação e matriz atualizadas.

## 8. Entregáveis

- Especificação `docs/advanced/specifications/ADV-23.md` (ou localização equivalente já adotada).
- Relatório `docs/advanced/reports/ADV-23.md` seguindo [MODELO-RELATORIO.md](../MODELO-RELATORIO.md).
- Código, testes e fixtures necessários, evidências locais e atualização da matriz central, sem duplicar documentos de EXP/CON.
- ADR quando houver mudança de arquitetura, dependência crítica, formato persistido, licença ou segurança; pendências manuais e externas com procedimento de validação.

## 9. Instrução final

Execute efetivamente ADV-23, não entregue apenas análise. Preserve alterações locais, não realize commits/push/publicação, não simule evidências e não avance automaticamente para outra fase. Classifique o resultado como CONCLUÍDO, PARCIAL ou BLOQUEADO e apresente os requisitos atendidos, testes, limitações e próxima ação.
