# KotobaBoy — Advanced Evolution (ADV-00 a ADV-23)

Pacote de especificações e prompts de implementação em português. Complementa EXP, CON, KB-UI-02 e os prompts auxiliares existentes. Não contém código implementado nem validação do repositório atual. Todos os requisitos começam como PENDING_AUDIT até a auditoria real.

## Como executar

Copie a pasta inteira para o repositório (por exemplo, `docs/prompts/advanced/`, respeitando a organização existente). No Codex, peça: **Leia REGRAS-GLOBAIS.md e execute integralmente prompts/ADV-00-project-audit-v3.md, seguindo as instruções locais do repositório.** Depois de revisar o relatório, execute a próxima fase aplicável. Não cole todos os prompts de uma vez.

As regras globais são parte vinculante de cada prompt. Se já houver um módulo EXP/CON equivalente, valide e evolua a implementação existente; não duplique. Não altere os gates de release nem habilite recursos bloqueados. O último relatório compartilhado indicava 29/29 Web, 3/3 Desktop, 65/65 storage e 4/4 fixtures de performance; números históricos, não certificação atual.

## Ordem recomendada

1. ADV-00 primeiro, depois ADV-01…05 (extração e automação).
2. ADV-06…12 (estudo e IA); ADV-13…17 (produtividade e estabilidade) podem avançar conforme dependências.
3. ADV-18…21 (quality center, instalação, arquitetura, desempenho).
4. ADV-22 e 23 (validação integrada e decisão de prontidão).

## Fases

| Fase | Prompt | Dependências ADV | Origem |
|---|---|---|---|
| ADV-00 | [Project Audit V3](prompts/ADV-00-project-audit-v3.md) | — | EXP-00…23; CON-00…19; KB-UI-02; KB-AUX-QA-02 |
| ADV-01 | [Game Compatibility Center](prompts/ADV-01-game-compatibility-center.md) | ADV-00 | EXP-01/04/14; CON-02/05/10 |
| ADV-02 | [Hybrid Extraction Engine V2](prompts/ADV-02-hybrid-extraction-engine-v2.md) | ADV-00, ADV-01 | EXP-02/03/04/16; CON-04/05; KB-RUNTIME-01 |
| ADV-03 | [Game Font Studio](prompts/ADV-03-game-font-studio.md) | ADV-02 | EXP-03/04; CON-04/05 |
| ADV-04 | [Dialogue Reconstruction Engine](prompts/ADV-04-dialogue-reconstruction.md) | ADV-02 | EXP-02/05/06/13; CON-04/07/10 |
| ADV-05 | [Game Scenario Runner V2 e Session Replay](prompts/ADV-05-game-scenario-runner-v2.md) | ADV-00, ADV-01 | KB-AUX-QA-02; EXP-01/13; CON-02/10 |
| ADV-06 | [Japanese Learning Studio](prompts/ADV-06-japanese-learning-studio.md) | ADV-00, ADV-04 | EXP-07/08/09/12; CON-06/07/08 |
| ADV-07 | [Japanese Sentence Graph](prompts/ADV-07-sentence-graph.md) | ADV-06 | EXP-09; CON-06 |
| ADV-08 | [Conjugation Explorer](prompts/ADV-08-conjugation-explorer.md) | ADV-06 | EXP-09/12; CON-06/08 |
| ADV-09 | [Kanji Explorer V2](prompts/ADV-09-kanji-explorer-v2.md) | ADV-06 | EXP-09/12A/14; CON-06/08 |
| ADV-10 | [AI Model Lab](prompts/ADV-10-ai-model-lab.md) | ADV-00, ADV-04 | EXP-05/09/15/17; CON-06/07/11/12 |
| ADV-11 | [Context Memory V2](prompts/ADV-11-context-memory-v2.md) | ADV-04, ADV-06 | EXP-06/15/21A; CON-07/11/15 |
| ADV-12 | [Translation Feedback e Versionamento](prompts/ADV-12-translation-feedback.md) | ADV-10, ADV-11 | EXP-05/06/12; CON-07/08 |
| ADV-13 | [Command Palette e Global Search](prompts/ADV-13-command-palette.md) | ADV-00 | KB-UI-02; EXP-05/13/16/19 |
| ADV-14 | [Workspace Manager e múltiplas janelas](prompts/ADV-14-workspace-manager.md) | ADV-00, ADV-06, ADV-13 | EXP-10/20A; CON-09/14; KB-UI-02 |
| ADV-15 | [Background Task Center e Notification Center](prompts/ADV-15-background-task-center.md) | ADV-00 | EXP-02/05/11/15/17; CON-04/12 |
| ADV-16 | [Recovery Engine, Session Recovery e Storage](prompts/ADV-16-recovery-engine.md) | ADV-00, ADV-05, ADV-15 | EXP-01/13/20; CON-02/10/13 |
| ADV-17 | [Observability e Structured Logging](prompts/ADV-17-observability.md) | ADV-00, ADV-15 | EXP-00/16/19; CON-02/11/18 |
| ADV-18 | [Quality Center](prompts/ADV-18-quality-center.md) | ADV-00, ADV-05, ADV-17 | CON-00/01/18; EXP-22 |
| ADV-19 | [Setup, Component and Update Center](prompts/ADV-19-setup-update-center.md) | ADV-00, ADV-15, ADV-16, ADV-18 | EXP-17/20/23; CON-12/13/19 |
| ADV-20 | [Architecture Review V3](prompts/ADV-20-architecture-review-v3.md) | ADV-00, ADV-02, ADV-06, ADV-14, ADV-17, ADV-19 | KB-ARCH-01; KB-REF-01/02; KB-AUX-AGENTS-01 |
| ADV-21 | [Performance V3 e profiling](prompts/ADV-21-performance-v3.md) | ADV-00, ADV-02, ADV-05, ADV-10, ADV-14, ADV-15, ADV-17, ADV-20 | EXP-00/01/01A/10/16/22; CON-02/03/09/11/18 |
| ADV-22 | [Integration QA e gameplay real](prompts/ADV-22-integration-qa.md) | ADV-01, ADV-02, ADV-03, ADV-04, ADV-05, ADV-06, ADV-07, ADV-08, ADV-09, ADV-10, ADV-11, ADV-12, ADV-13, ADV-14, ADV-15, ADV-16, ADV-17, ADV-18, ADV-19, ADV-20, ADV-21 | EXP-22; CON-01/18; KB-QA-01; KB-AUX-QA-02 |
| ADV-23 | [Final Consolidation e preparação de release](prompts/ADV-23-final-consolidation.md) | ADV-18, ADV-19, ADV-20, ADV-21, ADV-22 | EXP-23; CON-18/19 |

## Arquivos de suporte

- [REGRAS-GLOBAIS.md](REGRAS-GLOBAIS.md) — arquitetura, execução, segurança, testes e evidências.
- [MATRIZ-RASTREABILIDADE.md](MATRIZ-RASTREABILIDADE.md) e [CSV](MATRIZ-RASTREABILIDADE.csv) — requisitos individuais, origem e dependências.
- [MODELO-RELATORIO.md](MODELO-RELATORIO.md) — checkpoint por fase.
- [GATES-E-PENDENCIAS.md](GATES-E-PENDENCIAS.md) — tratamento das pendências históricas e limites.

As decisões técnicas (bibliotecas, formatos, contratos e metas) são propostas condicionadas à auditoria, compatibilidade e licenças reais. Não é necessário pesquisar/instalar ferramentas novas para todos os módulos.
