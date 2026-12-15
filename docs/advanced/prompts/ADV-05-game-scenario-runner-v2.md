# ADV-05 — Game Scenario Runner V2 e Session Replay

**Prompt de implementação para Codex — executar no repositório KotobaBoy.**

## 1. Objetivo e contexto

Gravar e reproduzir inputs sincronizados a frames para reproduzir bugs, testes, corpus e benchmarks sem prometer determinismo universal.

Origem e escopo relacionado: KB-AUX-QA-02; EXP-01/13; CON-02/10.

Leia integralmente [REGRAS-GLOBAIS.md](../REGRAS-GLOBAIS.md) antes de alterar arquivos. Este prompt complementa as fases anteriores; faça auditoria real e implemente somente lacunas. Não trate caminhos, contratos ou comandos sugeridos como existentes sem verificação.

## 2. Dependências e preparação

[ADV-00 — Project Audit V3](ADV-00-project-audit-v3.md); [ADV-01 — Game Compatibility Center](ADV-01-game-compatibility-center.md)

Verifique evidências das dependências e seus contratos reais. Uma fase parcial não bloqueia requisitos independentes; documente quais capacidades estão indisponíveis e não crie substitutos fictícios. Antes de editar, registre git status, regras aplicáveis, versões e baseline dos testes impactados. Defina os limites e os critérios de sucesso mensuráveis na especificação SDD.

## 3. Requisitos funcionais e técnicos

### ADV-05-R01

Audite runner existente; preserve teste local-rom-runtime.spec.ts e fixtures homebrew. Identifique pontos reais de controle de frame e input no runtime.

### ADV-05-R02

Implemente formato versionado de cenário e replay: ROM hash, plataforma, core/ABI, config, estado inicial, sequência frame/tick, máscaras de input press/release, checkpoints, observações e limites. Registre fontes de não determinismo (RTC, RNG, eventos externos, timing).

### ADV-05-R03

Grave inputs reais sem interferir no pacing; fila limitada, estados gravando/parado/erro, confirmação de armazenamento. Reproduza com agenda por frame, cancelamento e neutralização das teclas ao finalizar; não use sleeps como sincronização principal.

### ADV-05-R04

Valide compatibilidade de checkpoints e hash, recuperação de save state, branching e links de mídia na timeline. Diferencie replay determinístico de simples restauração de estado; compare evidências por pontos de controle.

### ADV-05-R05

Implemente runner CLI/test fixtures com asserts de framebuffer/regiões, contador, estado seguro, áudio e OCR; limite duração, inputs e armazenamento. Falha de checkpoint mostra divergência e interrompe/revela resultado, não força estado para passar.

### ADV-05-R06

FireRed opt-in: confirme idioma, construa checkpoints locais observados (título, nova partida, diálogo, primeira área quando viável). Não suponha sequência/offset. Preserve ROM e SRAM; outputs comerciais locais e fora de CI. Integre casos de OCR real durante gameplay e benchmarks repetíveis.

## 4. Arquitetura, contratos e dados

ScenarioManifest, InputEvent { frame, buttons, action }, CheckpointRef { stateHash, compatibility }, Observation, ReplayResult { outcome, firstDivergence?, evidence }. Contratos e comandos de teste somente em build isolado; gravação de inputs do produto usa API mínima autorizada. Dados binários com limites e checksum; arquivos de replay não executam scripts. Runner pode usar Rust para controle determinístico e Playwright para interface observável. Timeline guarda lineage e ordem subsegundo.

Mapeie o fluxo de entrada → validação → execução → resultado → persistência/UI e as fronteiras de erro. Defina tipos, estados, invariantes, versionamento, ownership, limites e política de recuperação antes de implementar. Adapte a estrutura à arquitetura real; não introduza classes/crates/diretórios vazios. Quando houver evolução de schema, inclua migration incremental, teste de upgrade, integridade e rollback compatível. Quando houver UI, mantenha HTML/SCSS externos, interfaces em `.model.ts`, ícones existentes, acessibilidade, i18n conforme projeto e estados carregando/vazio/erro/indisponível reais.

## 5. Plano incremental de execução

1. Auditar a implementação e criar a matriz dos requisitos ADV-05-Rxx com referências ao código, testes e fases de origem. Registrar baseline e decisões pendentes.
2. Definir contratos, invariantes e testes de unidade/integração; implementar a menor mudança coerente primeiro. Preservar dados e compatibilidade.
3. Implementar integrações e interface/CLI aplicáveis, incluindo estados de falha, cancelamento, isolamento e persistência. Usar infraestrutura existente.
4. Executar casos de teste específicos abaixo, corrigir regressões e coletar evidências; separar mocks, integração real, QA manual e dados não disponíveis.
5. Atualizar documentação, matriz central, ADRs e instruções dos agentes se necessário. Encerrar com relatório de checkpoint antes da próxima fase.

## 6. Casos de teste e evidências obrigatórias

- **ADV-05-T01:** Homebrew: gravar/reproduzir movimento, pause/frame advance, save/load com restauração observável e divergência detectada.
- **ADV-05-T02:** Hash/core incompatível, evento fora de ordem, arquivo truncado, timeout, cancelamento e input preso.
- **ADV-05-T03:** Troca de sessão durante replay, crash/interrupção e isolamento SRAM; nenhuma modificação na ROM original.
- **ADV-05-T04:** FireRed opt-in real: checkpoint, diálogo/OCR e comparação de duas execuções; skip explícito se ausente.
- **ADV-05-T05:** Playwright controles/replay/timeline e teste Rust do scheduler.

Para cada caso registre pré-condição, dados/fixture, passos, resultado esperado, resultado real, ambiente, versão e referência de evidência. Adicione casos de regressão para bugs encontrados. Não contabilize skips como passes. Execute quality gates globais proporcionais ao impacto, usando comandos efetivamente existentes.

## 7. Critérios de aceite

- [ ] Runner reproduz cenário homebrew com evidência; determinismo limitado ao ambiente comprovado.
- [ ] Replay e checkpoints versionados, seguros, reproduzíveis; corpus/benchmarks integram IDs de cenário.
- [ ] Cada requisito Rxx possui teste/evidência ou bloqueio explícito; nenhuma duplicação de funcionalidades existentes.
- [ ] Arquitetura, segurança, desempenho e dados do usuário preservados.
- [ ] Testes impactados executados e resultados registrados, documentação e matriz atualizadas.

## 8. Entregáveis

- Especificação `docs/advanced/specifications/ADV-05.md` (ou localização equivalente já adotada).
- Relatório `docs/advanced/reports/ADV-05.md` seguindo [MODELO-RELATORIO.md](../MODELO-RELATORIO.md).
- Código, testes e fixtures necessários, evidências locais e atualização da matriz central, sem duplicar documentos de EXP/CON.
- ADR quando houver mudança de arquitetura, dependência crítica, formato persistido, licença ou segurança; pendências manuais e externas com procedimento de validação.

## 9. Instrução final

Execute efetivamente ADV-05, não entregue apenas análise. Preserve alterações locais, não realize commits/push/publicação, não simule evidências e não avance automaticamente para outra fase. Classifique o resultado como CONCLUÍDO, PARCIAL ou BLOQUEADO e apresente os requisitos atendidos, testes, limitações e próxima ação.
