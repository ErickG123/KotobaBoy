# ADV-06 — Japanese Learning Studio

**Prompt de implementação para Codex — executar no repositório KotobaBoy.**

## 1. Objetivo e contexto

Unificar o estudo de uma frase real do jogo em um workspace integrado, reutilizando o motor linguístico e de aprendizado existentes.

Origem e escopo relacionado: EXP-07/08/09/12; CON-06/07/08.

Leia integralmente [REGRAS-GLOBAIS.md](../REGRAS-GLOBAIS.md) antes de alterar arquivos. Este prompt complementa as fases anteriores; faça auditoria real e implemente somente lacunas. Não trate caminhos, contratos ou comandos sugeridos como existentes sem verificação.

## 2. Dependências e preparação

[ADV-00 — Project Audit V3](ADV-00-project-audit-v3.md); [ADV-04 — Dialogue Reconstruction Engine](ADV-04-dialogue-reconstruction.md)

Verifique evidências das dependências e seus contratos reais. Uma fase parcial não bloqueia requisitos independentes; documente quais capacidades estão indisponíveis e não crie substitutos fictícios. Antes de editar, registre git status, regras aplicáveis, versões e baseline dos testes impactados. Defina os limites e os critérios de sucesso mensuráveis na especificação SDD.

## 3. Requisitos funcionais e técnicos

### ADV-06-R01

Mapeie páginas e serviços de OCR, dicionário, gramática, kanji, flashcards, tradução, conhecimento e histórico; componha APIs existentes, não crie segunda base linguística.

### ADV-06-R02

Implemente workspace com origem do diálogo, captura, texto original/corrigido, furigana ruby, tokens selecionáveis, tradução literal/natural, análise de partículas, conjugações, notas, exemplos e ocorrências anteriores.

### ADV-06-R03

Integre assistência progressiva em níveis, modo Manual/Assistido/Imersão/Estudo/JLPT, revelação por palavra/frase, indicação de incerteza e controle de pausa com ownership. Não revele traduções escondidas por atalhos, tooltips ou acessibilidade inadvertidamente.

### ADV-06-R04

Permita salvar palavras/sentidos, criar flashcards com origem e mídia autorizada, caderno de gramática, exercícios, revisão diária e navegar de volta ao jogo/checkpoint sem reset acidental.

### ADV-06-R05

Separe texto original, correções, tokenização, análise e tradução versionadas; preserve offsets Unicode e associação a sourceId/branch/learner. Mostre proveniência de significados, leituras, gramática e JLPT estimado/unknown.

### ADV-06-R06

Integre Speech/TTS existente apenas quando disponível, atalhos, painéis redimensionáveis, teclado e layout 1024×768; operações demoradas fora do runtime, loading localizado.

### ADV-06-R07

Consolide revisão diária e mídia de flashcards/export Anki se EXP-12 ainda parcial. Preserve tentativa original, rubrica humana versionada e reprocessamento explícito; exporte pacote com referências válidas, teste importação real quando Anki disponível. TTS offline com waveform/cache/export deve ser tratado em conjunto com ADV-19; não capture waveform fictício do Web Speech.

## 4. Arquitetura, contratos e dados

StudyWorkspaceContext { learnerId, sourceId, dialogueRevision, branchId, assistanceMode }, TokenSelection, StudyAction, AnalysisViewModel. Compose facades por domínio; não faça chamadas IPC em componentes. Estado derivado e rotas profundas com IDs validados. Dados de estudo persistidos pelos repositories existentes; ações idempotentes e visibilidade controlada por política de assistência. Links para ADV-07/08/09 devem usar contratos existentes até os módulos ficarem disponíveis.

Mapeie o fluxo de entrada → validação → execução → resultado → persistência/UI e as fronteiras de erro. Defina tipos, estados, invariantes, versionamento, ownership, limites e política de recuperação antes de implementar. Adapte a estrutura à arquitetura real; não introduza classes/crates/diretórios vazios. Quando houver evolução de schema, inclua migration incremental, teste de upgrade, integridade e rollback compatível. Quando houver UI, mantenha HTML/SCSS externos, interfaces em `.model.ts`, ícones existentes, acessibilidade, i18n conforme projeto e estados carregando/vazio/erro/indisponível reais.

## 5. Plano incremental de execução

1. Auditar a implementação e criar a matriz dos requisitos ADV-06-Rxx com referências ao código, testes e fases de origem. Registrar baseline e decisões pendentes.
2. Definir contratos, invariantes e testes de unidade/integração; implementar a menor mudança coerente primeiro. Preservar dados e compatibilidade.
3. Implementar integrações e interface/CLI aplicáveis, incluindo estados de falha, cancelamento, isolamento e persistência. Usar infraestrutura existente.
4. Executar casos de teste específicos abaixo, corrigir regressões e coletar evidências; separar mocks, integração real, QA manual e dados não disponíveis.
5. Atualizar documentação, matriz central, ADRs e instruções dos agentes se necessário. Encerrar com relatório de checkpoint antes da próxima fase.

## 6. Casos de teste e evidências obrigatórias

- **ADV-06-T01:** Frase japonesa com kanji/kana, tokens compostos, correção, furigana, offsets de caracteres suplementares e seleção por teclado.
- **ADV-06-T02:** Revelação parcial, alteração de modo, reload, troca de jogo/ramo, erro de provider e retorno à sessão preservada.
- **ADV-06-T03:** Criação de cartão, dedup por sentido, persistência após reinício e isolamento de aprendizes.
- **ADV-06-T04:** Playwright fluxo inteiro com fixtures e desktop com OCR/NLP reais quando disponíveis; a11y de ruby e painéis.

Para cada caso registre pré-condição, dados/fixture, passos, resultado esperado, resultado real, ambiente, versão e referência de evidência. Adicione casos de regressão para bugs encontrados. Não contabilize skips como passes. Execute quality gates globais proporcionais ao impacto, usando comandos efetivamente existentes.

## 7. Critérios de aceite

- [ ] Workspace acessível integra dados reais existentes e não duplica persistência.
- [ ] Nenhuma classificação JLPT fabricada; progresso não atribuído apenas por exposição; sessão e áudio preservados.
- [ ] Cada requisito Rxx possui teste/evidência ou bloqueio explícito; nenhuma duplicação de funcionalidades existentes.
- [ ] Arquitetura, segurança, desempenho e dados do usuário preservados.
- [ ] Testes impactados executados e resultados registrados, documentação e matriz atualizadas.

## 8. Entregáveis

- Especificação `docs/advanced/specifications/ADV-06.md` (ou localização equivalente já adotada).
- Relatório `docs/advanced/reports/ADV-06.md` seguindo [MODELO-RELATORIO.md](../MODELO-RELATORIO.md).
- Código, testes e fixtures necessários, evidências locais e atualização da matriz central, sem duplicar documentos de EXP/CON.
- ADR quando houver mudança de arquitetura, dependência crítica, formato persistido, licença ou segurança; pendências manuais e externas com procedimento de validação.

## 9. Instrução final

Execute efetivamente ADV-06, não entregue apenas análise. Preserve alterações locais, não realize commits/push/publicação, não simule evidências e não avance automaticamente para outra fase. Classifique o resultado como CONCLUÍDO, PARCIAL ou BLOQUEADO e apresente os requisitos atendidos, testes, limitações e próxima ação.
