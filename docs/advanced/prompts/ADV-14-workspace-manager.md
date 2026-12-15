# ADV-14 — Workspace Manager e múltiplas janelas

**Prompt de implementação para Codex — executar no repositório KotobaBoy.**

## 1. Objetivo e contexto

Permitir layouts reutilizáveis e separar emulação/estudo em janelas nativas sem duplicar o core ou perder sessão.

Origem e escopo relacionado: EXP-10/20A; CON-09/14; KB-UI-02.

Leia integralmente [REGRAS-GLOBAIS.md](../REGRAS-GLOBAIS.md) antes de alterar arquivos. Este prompt complementa as fases anteriores; faça auditoria real e implemente somente lacunas. Não trate caminhos, contratos ou comandos sugeridos como existentes sem verificação.

## 2. Dependências e preparação

[ADV-00 — Project Audit V3](ADV-00-project-audit-v3.md); [ADV-06 — Japanese Learning Studio](ADV-06-japanese-learning-studio.md); [ADV-13 — Command Palette e Global Search](ADV-13-command-palette.md)

Verifique evidências das dependências e seus contratos reais. Uma fase parcial não bloqueia requisitos independentes; documente quais capacidades estão indisponíveis e não crie substitutos fictícios. Antes de editar, registre git status, regras aplicáveis, versões e baseline dos testes impactados. Defina os limites e os critérios de sucesso mensuráveis na especificação SDD.

## 3. Requisitos funcionais e técnicos

### ADV-14-R01

Audite shell, splitter, modos Focus/Study/Immersion e second screen. Modele layouts versionados com painéis, proporções, visibilidade, posição e preferências por perfil; inclua presets e reset.

### ADV-14-R02

Implemente arraste/redimensionamento por teclado e mouse, limites mínimos, persistência e recuperação de layout inválido; 1024×768 até monitores grandes, DPI e fullscreen.

### ADV-14-R03

Implemente janelas secundárias Tauri para estudo, dicionário ou diagnóstico somente onde viável, com capabilities mínimas e sincronização por eventos versionados; sessão única pertence ao backend, não a cada WebView.

### ADV-14-R04

Defina ownership de controles e áudio: janela principal ou foco explícito, evitar input duplicado e streams múltiplos; fechamento de janela secundária não encerra jogo; listeners liberados e estado recuperado ao reconectar.

### ADV-14-R05

Restaure janelas em monitores existentes, normalize coordenadas/DPI, fallback quando monitor removido; persistência por layout, sem armazenar dados sensíveis desnecessários.

### ADV-14-R06

Integre overlay e second screen existentes sem duplicar PWA/LAN; suporte acessibilidade e modo compacto; não faça refatoração de renderer que reinicialize mGBA.

### ADV-14-R07

Para Second Screen LAN já prevista em CON-14, audite merge causal e implemente somente lacunas viáveis de pareamento autenticado, revogação, fila offline e resolução assistida de conflitos. Não exponha SQLite à rede; PWA HTTPS requer hospedagem aprovada. Playwright emulação móvel não substitui Android/iOS físico.

## 4. Arquitetura, contratos e dados

WorkspaceLayout { version, panels, ratios, windowRoles, displayHints }, WindowRole, SessionViewState, WindowEvent { sessionId, seq, payload }. Backend authoritative para sessão; snapshots e eventos com seq/reattach; frontend stores por janela. Persistência atomizada e fallback padrão. Tauri window labels únicos e capabilities explicitamente revisadas. Nenhuma duplicação de OCR job ou áudio por janela.

Mapeie o fluxo de entrada → validação → execução → resultado → persistência/UI e as fronteiras de erro. Defina tipos, estados, invariantes, versionamento, ownership, limites e política de recuperação antes de implementar. Adapte a estrutura à arquitetura real; não introduza classes/crates/diretórios vazios. Quando houver evolução de schema, inclua migration incremental, teste de upgrade, integridade e rollback compatível. Quando houver UI, mantenha HTML/SCSS externos, interfaces em `.model.ts`, ícones existentes, acessibilidade, i18n conforme projeto e estados carregando/vazio/erro/indisponível reais.

## 5. Plano incremental de execução

1. Auditar a implementação e criar a matriz dos requisitos ADV-14-Rxx com referências ao código, testes e fases de origem. Registrar baseline e decisões pendentes.
2. Definir contratos, invariantes e testes de unidade/integração; implementar a menor mudança coerente primeiro. Preservar dados e compatibilidade.
3. Implementar integrações e interface/CLI aplicáveis, incluindo estados de falha, cancelamento, isolamento e persistência. Usar infraestrutura existente.
4. Executar casos de teste específicos abaixo, corrigir regressões e coletar evidências; separar mocks, integração real, QA manual e dados não disponíveis.
5. Atualizar documentação, matriz central, ADRs e instruções dos agentes se necessário. Encerrar com relatório de checkpoint antes da próxima fase.

## 6. Casos de teste e evidências obrigatórias

- **ADV-14-T01:** Resize, reset, restore após reload, layout inválido, janela mínima, full screen e redução de movimento.
- **ADV-14-T02:** Abrir/fechar segunda janela, troca de ROM, evento fora de ordem, foco/tecla solta e sessão permanece ativa.
- **ADV-14-T03:** Monitor ausente/DPI em teste simulado; QA físico multi-monitor separado.
- **ADV-14-T04:** Playwright web layouts, desktop CDP janelas quando suportado; teste nativo de lifecycle e ausência de segundo core.

Para cada caso registre pré-condição, dados/fixture, passos, resultado esperado, resultado real, ambiente, versão e referência de evidência. Adicione casos de regressão para bugs encontrados. Não contabilize skips como passes. Execute quality gates globais proporcionais ao impacto, usando comandos efetivamente existentes.

## 7. Critérios de aceite

- [ ] Layouts funcionais e persistidos; janelas independentes sem duplicar runtime ou input.
- [ ] Limitações de DPI/monitores físicos registradas, capabilities mínimas comprovadas.
- [ ] Cada requisito Rxx possui teste/evidência ou bloqueio explícito; nenhuma duplicação de funcionalidades existentes.
- [ ] Arquitetura, segurança, desempenho e dados do usuário preservados.
- [ ] Testes impactados executados e resultados registrados, documentação e matriz atualizadas.

## 8. Entregáveis

- Especificação `docs/advanced/specifications/ADV-14.md` (ou localização equivalente já adotada).
- Relatório `docs/advanced/reports/ADV-14.md` seguindo [MODELO-RELATORIO.md](../MODELO-RELATORIO.md).
- Código, testes e fixtures necessários, evidências locais e atualização da matriz central, sem duplicar documentos de EXP/CON.
- ADR quando houver mudança de arquitetura, dependência crítica, formato persistido, licença ou segurança; pendências manuais e externas com procedimento de validação.

## 9. Instrução final

Execute efetivamente ADV-14, não entregue apenas análise. Preserve alterações locais, não realize commits/push/publicação, não simule evidências e não avance automaticamente para outra fase. Classifique o resultado como CONCLUÍDO, PARCIAL ou BLOQUEADO e apresente os requisitos atendidos, testes, limitações e próxima ação.
