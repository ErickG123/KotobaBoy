# ADV-19 — Setup, Component and Update Center

**Prompt de implementação para Codex — executar no repositório KotobaBoy.**

## 1. Objetivo e contexto

Simplificar instalação offline, componentes, configuração inicial e atualizações verificadas sem depender de toolchain global do usuário.

Origem e escopo relacionado: EXP-17/20/23; CON-12/13/19.

Leia integralmente [REGRAS-GLOBAIS.md](../REGRAS-GLOBAIS.md) antes de alterar arquivos. Este prompt complementa as fases anteriores; faça auditoria real e implemente somente lacunas. Não trate caminhos, contratos ou comandos sugeridos como existentes sem verificação.

## 2. Dependências e preparação

[ADV-00 — Project Audit V3](ADV-00-project-audit-v3.md); [ADV-15 — Background Task Center e Notification Center](ADV-15-background-task-center.md); [ADV-16 — Recovery Engine, Session Recovery e Storage](ADV-16-recovery-engine.md); [ADV-18 — Quality Center](ADV-18-quality-center.md)

Verifique evidências das dependências e seus contratos reais. Uma fase parcial não bloqueia requisitos independentes; documente quais capacidades estão indisponíveis e não crie substitutos fictícios. Antes de editar, registre git status, regras aplicáveis, versões e baseline dos testes impactados. Defina os limites e os critérios de sucesso mensuráveis na especificação SDD.

## 3. Requisitos funcionais e técnicos

### ADV-19-R01

Audite bootstrap/doctor, instalador NSIS/MSI, Component Manager, runtime Python/OCR, dicionários, modelos e mGBA. Separe dependências dev de componentes runtime e inventarie licenças transitivas.

### ADV-19-R02

Implemente Setup Wizard com detecção real de recursos, modo offline, escolha explícita de modelos/datasets, tamanho/licença, configuração de caminhos e diagnóstico. Não baixe modelos pesados nem solicite admin sem necessidade/consentimento.

### ADV-19-R03

Conclua catálogo versionado e assinado: manifesto por plataforma/arquitetura, versão, compatibilidade, dependências, tamanho, hashes, origem de confiança, política de chaves, revogação/rotação e rejeição de downgrade não autorizado. Hash não substitui assinatura; sem chave privada de produção no repo.

### ADV-19-R04

Implemente download com limites, staging seguro, verificação de assinatura e hash, extração protegida, teste de saúde, ativação atômica, rollback e recuperação de interrupção; preservar versão anterior, uso offline e limpeza de componentes não referenciados.

### ADV-19-R05

Empacote runtime OCR isolado (Python/ONNX conforme POC) com lock e licenças, worker persistente e sem dependência de Python global; modelos separáveis, teste em Windows limpo, fallback manual quando indisponível.

### ADV-19-R06

Implemente Update Center com manifesto/assinatura verificados, changelog local, consentimento de instalar, backup pré-upgrade e rollback compatível. Não publicar feed, assinar ou contratar certificado sem autorização. Importe metadados locais de jogo/capa e recursos via Import Wizard, com preview e validação; tags, favoritos e coleções se faltantes, sem scraping/upload.

### ADV-19-R07

Avalie TTS japonês offline que produza PCM/waveform (Open JTalk, VOICEVOX ou outro somente após verificar motor, modelo e licença de voz). Prova de conceito com cache por voz/texto/velocidade/versão, export WAV ou formato suportado, preview, ducking e retomada. Preserve Web Speech como fallback sem export, limite tarefas e confirme voz audível/microfone por QA apropriado.

## 4. Arquitetura, contratos e dados

ComponentManifest, TrustedKeyPolicy, InstallTransaction, HealthCheckResult, UpdateCandidate, SetupState. Catálogo de teste assinado com chave exclusiva de fixtures; chaves de produção gerenciadas externamente. Transações journal/staging via ADV-16. Reutilize updater Tauri se compatível e verifique documentação da versão instalada; não crie updater inseguro alternativo. Instalação/atualização do aplicativo e componentes são processos distintos.

Mapeie o fluxo de entrada → validação → execução → resultado → persistência/UI e as fronteiras de erro. Defina tipos, estados, invariantes, versionamento, ownership, limites e política de recuperação antes de implementar. Adapte a estrutura à arquitetura real; não introduza classes/crates/diretórios vazios. Quando houver evolução de schema, inclua migration incremental, teste de upgrade, integridade e rollback compatível. Quando houver UI, mantenha HTML/SCSS externos, interfaces em `.model.ts`, ícones existentes, acessibilidade, i18n conforme projeto e estados carregando/vazio/erro/indisponível reais.

## 5. Plano incremental de execução

1. Auditar a implementação e criar a matriz dos requisitos ADV-19-Rxx com referências ao código, testes e fases de origem. Registrar baseline e decisões pendentes.
2. Definir contratos, invariantes e testes de unidade/integração; implementar a menor mudança coerente primeiro. Preservar dados e compatibilidade.
3. Implementar integrações e interface/CLI aplicáveis, incluindo estados de falha, cancelamento, isolamento e persistência. Usar infraestrutura existente.
4. Executar casos de teste específicos abaixo, corrigir regressões e coletar evidências; separar mocks, integração real, QA manual e dados não disponíveis.
5. Atualizar documentação, matriz central, ADRs e instruções dos agentes se necessário. Encerrar com relatório de checkpoint antes da próxima fase.

## 6. Casos de teste e evidências obrigatórias

- **ADV-19-T01:** Assinatura inválida, chave revogada, hash incorreto, downgrade, dependência incompatível, arquivo malicioso, disco cheio e interrupção em cada etapa.
- **ADV-19-T02:** Instalação/rollback em perfil temporário, sem Python global, cold/warm OCR real quando modelo disponível.
- **ADV-19-T03:** Upgrade e desinstalação preservando dados, update rejeitado, modo offline e download cancelado.
- **ADV-19-T04:** Playwright wizard/component/update e import de mídia; QA NSIS em Windows limpo e certificado real separados.

Para cada caso registre pré-condição, dados/fixture, passos, resultado esperado, resultado real, ambiente, versão e referência de evidência. Adicione casos de regressão para bugs encontrados. Não contabilize skips como passes. Execute quality gates globais proporcionais ao impacto, usando comandos efetivamente existentes.

## 7. Critérios de aceite

- [ ] Catálogo e instalação transacional verificados com fixtures; runtime empacotado testado ou bloqueio específico.
- [ ] Nenhuma atualização não autenticada, publicação ou assinatura de produção simulada.
- [ ] Cada requisito Rxx possui teste/evidência ou bloqueio explícito; nenhuma duplicação de funcionalidades existentes.
- [ ] Arquitetura, segurança, desempenho e dados do usuário preservados.
- [ ] Testes impactados executados e resultados registrados, documentação e matriz atualizadas.

## 8. Entregáveis

- Especificação `docs/advanced/specifications/ADV-19.md` (ou localização equivalente já adotada).
- Relatório `docs/advanced/reports/ADV-19.md` seguindo [MODELO-RELATORIO.md](../MODELO-RELATORIO.md).
- Código, testes e fixtures necessários, evidências locais e atualização da matriz central, sem duplicar documentos de EXP/CON.
- ADR quando houver mudança de arquitetura, dependência crítica, formato persistido, licença ou segurança; pendências manuais e externas com procedimento de validação.

## 9. Instrução final

Execute efetivamente ADV-19, não entregue apenas análise. Preserve alterações locais, não realize commits/push/publicação, não simule evidências e não avance automaticamente para outra fase. Classifique o resultado como CONCLUÍDO, PARCIAL ou BLOQUEADO e apresente os requisitos atendidos, testes, limitações e próxima ação.
