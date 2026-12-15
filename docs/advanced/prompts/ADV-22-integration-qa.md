# ADV-22 — Integration QA e gameplay real

**Prompt de implementação para Codex — executar no repositório KotobaBoy.**

## 1. Objetivo e contexto

Executar validação integrada das funcionalidades ADV e pendências EXP/CON, com foco em fluxo real e evidências de regressão.

Origem e escopo relacionado: EXP-22; CON-01/18; KB-QA-01; KB-AUX-QA-02.

Leia integralmente [REGRAS-GLOBAIS.md](../REGRAS-GLOBAIS.md) antes de alterar arquivos. Este prompt complementa as fases anteriores; faça auditoria real e implemente somente lacunas. Não trate caminhos, contratos ou comandos sugeridos como existentes sem verificação.

## 2. Dependências e preparação

[ADV-01 — Game Compatibility Center](ADV-01-game-compatibility-center.md); [ADV-02 — Hybrid Extraction Engine V2](ADV-02-hybrid-extraction-engine-v2.md); [ADV-03 — Game Font Studio](ADV-03-game-font-studio.md); [ADV-04 — Dialogue Reconstruction Engine](ADV-04-dialogue-reconstruction.md); [ADV-05 — Game Scenario Runner V2 e Session Replay](ADV-05-game-scenario-runner-v2.md); [ADV-06 — Japanese Learning Studio](ADV-06-japanese-learning-studio.md); [ADV-07 — Japanese Sentence Graph](ADV-07-sentence-graph.md); [ADV-08 — Conjugation Explorer](ADV-08-conjugation-explorer.md); [ADV-09 — Kanji Explorer V2](ADV-09-kanji-explorer-v2.md); [ADV-10 — AI Model Lab](ADV-10-ai-model-lab.md); [ADV-11 — Context Memory V2](ADV-11-context-memory-v2.md); [ADV-12 — Translation Feedback e Versionamento](ADV-12-translation-feedback.md); [ADV-13 — Command Palette e Global Search](ADV-13-command-palette.md); [ADV-14 — Workspace Manager e múltiplas janelas](ADV-14-workspace-manager.md); [ADV-15 — Background Task Center e Notification Center](ADV-15-background-task-center.md); [ADV-16 — Recovery Engine, Session Recovery e Storage](ADV-16-recovery-engine.md); [ADV-17 — Observability e Structured Logging](ADV-17-observability.md); [ADV-18 — Quality Center](ADV-18-quality-center.md); [ADV-19 — Setup, Component and Update Center](ADV-19-setup-update-center.md); [ADV-20 — Architecture Review V3](ADV-20-architecture-review-v3.md); [ADV-21 — Performance V3 e profiling](ADV-21-performance-v3.md)

Verifique evidências das dependências e seus contratos reais. Uma fase parcial não bloqueia requisitos independentes; documente quais capacidades estão indisponíveis e não crie substitutos fictícios. Antes de editar, registre git status, regras aplicáveis, versões e baseline dos testes impactados. Defina os limites e os critérios de sucesso mensuráveis na especificação SDD.

## 3. Requisitos funcionais e técnicos

### ADV-22-R01

Atualize matriz de cobertura por requisito; preserve testes existentes e diferencie unitário, integração, web mock, desktop CDP, native, visual, corpus, hardware e manual. Testes inexistentes não são aprovados.

### ADV-22-R02

Execute fluxos end-to-end: importar homebrew, jogar, input, áudio, save/rewind/replay, OCR real e extração híbrida, diálogo reconstruído, NLP, tradução, estudo, feedback, persistência após restart e recuperação. FireRed local opt-in com idioma/revisão confirmados; evidência comercial local.

### ADV-22-R03

Valide isolamento por aprendiz/jogo/branch/sessão, resultados atrasados, troca de ROM, fila cheia, falha de worker/modelo, backup/restore, instalação e upgrade de schema atual desde versões distribuídas, inclusive v31 quando aplicável.

### ADV-22-R04

Valide UI V2, navegação, palette, busca, layout, múltiplas janelas, tarefas, logs, setup e qualidade; screenshots determinísticas, keyboard, IME, contraste, screen reader e DPI real quando disponível. Não confunda axe com conformidade integral.

### ADV-22-R05

Consolide pendências externas: corpus autorizado para diálogo/OCR/gramática, JLPT com proveniência, revisão humana de rubricas, voz audível/mic/gamepad/caneta, Anki, LAN/mobile/HTTPS, NSIS upgrade, assinatura e revisão legal. Execute apenas o que estiver autorizado/disponível. Preserve bloqueios EXP-18/21B/21C.

### ADV-22-R06

Execute security gates: capabilities, CSP, import malicioso, path traversal, redaction, assinatura de catálogo, rollback, exposição CDP e mecanismos de teste ausentes em release. Verifique que plugin executável permanece desabilitado até sandbox comprovada.

### ADV-22-R07

Gere roteiro de QA manual atualizado com passos, pré-requisitos, versão testada, resultado esperado/observado e evidência; integre Quality Center e atualize status de cada requisito, não fase inteira por um teste.

### ADV-22-R08

Para dificuldade linguística e analytics, revise sense keys/JLPT/gênero com fontes licenciadas, cobertura observada versus corpus integral, snapshots import/export, fuso/DST e downloads WebView2; não inferir compreensão ou tempo de leitura sem medição. Para leitura, teste contexto por capítulo, CSP, PDF/EPUB workers, TTS, OCR e lifecycle de originais.

## 4. Arquitetura, contratos e dados

Reutilize `qa.ps1` e configurações Playwright reais; suites Web/Desktop/Native/Upgrade/Security/Performance/LocalRom conforme disponibilidade. Testes determinísticos via fixtures isoladas, mocks estritos no web, real IPC no desktop. CI remoto apenas com autorização e vínculo ao commit candidato. Artefatos por runId e revisão, retenção e redaction. Matriz de cobertura sem duplicar totais de sub-suítes.

Mapeie o fluxo de entrada → validação → execução → resultado → persistência/UI e as fronteiras de erro. Defina tipos, estados, invariantes, versionamento, ownership, limites e política de recuperação antes de implementar. Adapte a estrutura à arquitetura real; não introduza classes/crates/diretórios vazios. Quando houver evolução de schema, inclua migration incremental, teste de upgrade, integridade e rollback compatível. Quando houver UI, mantenha HTML/SCSS externos, interfaces em `.model.ts`, ícones existentes, acessibilidade, i18n conforme projeto e estados carregando/vazio/erro/indisponível reais.

## 5. Plano incremental de execução

1. Auditar a implementação e criar a matriz dos requisitos ADV-22-Rxx com referências ao código, testes e fases de origem. Registrar baseline e decisões pendentes.
2. Definir contratos, invariantes e testes de unidade/integração; implementar a menor mudança coerente primeiro. Preservar dados e compatibilidade.
3. Implementar integrações e interface/CLI aplicáveis, incluindo estados de falha, cancelamento, isolamento e persistência. Usar infraestrutura existente.
4. Executar casos de teste específicos abaixo, corrigir regressões e coletar evidências; separar mocks, integração real, QA manual e dados não disponíveis.
5. Atualizar documentação, matriz central, ADRs e instruções dos agentes se necessário. Encerrar com relatório de checkpoint antes da próxima fase.

## 6. Casos de teste e evidências obrigatórias

- **ADV-22-T01:** Vitest, lint/typecheck/AST, Cargo fmt/clippy/test/check, Pytest, build Angular/mGBA/Tauri, Playwright web/desktop e visual.
- **ADV-22-T02:** Homebrew real e OCR real; FireRed opt-in; prove avanço de frames durante inferência e restauração observável de estado.
- **ADV-22-T03:** Fault injection, migration e backup, assinatura inválida, dados isolados, antisspoiler adversarial, offline.
- **ADV-22-T04:** QA físico e revisão humana registrados separadamente; não simule confirmação.
- **ADV-22-T05:** Reporte falhas, flaky, skips, tempos, logs e trace suportado; não altere snapshots sem revisão.

Para cada caso registre pré-condição, dados/fixture, passos, resultado esperado, resultado real, ambiente, versão e referência de evidência. Adicione casos de regressão para bugs encontrados. Não contabilize skips como passes. Execute quality gates globais proporcionais ao impacto, usando comandos efetivamente existentes.

## 7. Critérios de aceite

- [ ] Matriz integral com evidências por requisito; regressões críticas tratadas ou bloqueadas de forma explícita.
- [ ] Quality gate real por ambiente; CI remoto e QA manual não apresentados como PASS quando não executados.
- [ ] Cada requisito Rxx possui teste/evidência ou bloqueio explícito; nenhuma duplicação de funcionalidades existentes.
- [ ] Arquitetura, segurança, desempenho e dados do usuário preservados.
- [ ] Testes impactados executados e resultados registrados, documentação e matriz atualizadas.

## 8. Entregáveis

- Especificação `docs/advanced/specifications/ADV-22.md` (ou localização equivalente já adotada).
- Relatório `docs/advanced/reports/ADV-22.md` seguindo [MODELO-RELATORIO.md](../MODELO-RELATORIO.md).
- Código, testes e fixtures necessários, evidências locais e atualização da matriz central, sem duplicar documentos de EXP/CON.
- ADR quando houver mudança de arquitetura, dependência crítica, formato persistido, licença ou segurança; pendências manuais e externas com procedimento de validação.

## 9. Instrução final

Execute efetivamente ADV-22, não entregue apenas análise. Preserve alterações locais, não realize commits/push/publicação, não simule evidências e não avance automaticamente para outra fase. Classifique o resultado como CONCLUÍDO, PARCIAL ou BLOQUEADO e apresente os requisitos atendidos, testes, limitações e próxima ação.
