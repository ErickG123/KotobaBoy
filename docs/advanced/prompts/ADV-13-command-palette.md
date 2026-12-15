# ADV-13 — Command Palette e Global Search

**Prompt de implementação para Codex — executar no repositório KotobaBoy.**

## 1. Objetivo e contexto

Facilitar acesso a dezenas de funcionalidades, pesquisa transversal e atalhos sem interromper gameplay ou expor dados.

Origem e escopo relacionado: KB-UI-02; EXP-05/13/16/19.

Leia integralmente [REGRAS-GLOBAIS.md](../REGRAS-GLOBAIS.md) antes de alterar arquivos. Este prompt complementa as fases anteriores; faça auditoria real e implemente somente lacunas. Não trate caminhos, contratos ou comandos sugeridos como existentes sem verificação.

## 2. Dependências e preparação

[ADV-00 — Project Audit V3](ADV-00-project-audit-v3.md)

Verifique evidências das dependências e seus contratos reais. Uma fase parcial não bloqueia requisitos independentes; documente quais capacidades estão indisponíveis e não crie substitutos fictícios. Antes de editar, registre git status, regras aplicáveis, versões e baseline dos testes impactados. Defina os limites e os critérios de sucesso mensuráveis na especificação SDD.

## 3. Requisitos funcionais e técnicos

### ADV-13-R01

Mapeie rotas, ações, permissões, atalhos atuais e estados necessários. Crie registry tipado de comandos com ID, título i18n, ícone, categoria, shortcut, disponibilidade e execução por handler permitido.

### ADV-13-R02

Implemente palette Ctrl+K configurável, pesquisa, ranking por relevância, categorias, histórico local opcional, navegação teclado, foco restaurado e fechamento Esc. Distinga comandos disponíveis/desabilitados e motivos.

### ADV-13-R03

Implemente busca global de jogos, diálogos, palavras, anotações e gramática via queries paginadas e índices existentes; filtre por aprendiz/ramo antes da consulta; destaque correspondências sem innerHTML inseguro.

### ADV-13-R04

Crie Quick Dictionary contextual com seleção de palavra, consulta sem perder sessão, modo de assistência preservado. Não revele tradução escondida involuntariamente.

### ADV-13-R05

Centralize Shortcut Manager: detecção de conflitos com input do emulador, campos editáveis/IME japonês, modificadores, foco, keyup/blur; remapeamento persistido e reset seguro.

### ADV-13-R06

Ações destrutivas exigem confirmação existente; nenhuma string importada executa código, shell ou IPC arbitrário. Não invente comandos para rotas ausentes.

## 4. Arquitetura, contratos e dados

CommandDescriptor { id, labelKey, category, icon, shortcut?, canExecute, handler }, SearchHit { domain, id, title, snippet, route, scope }, ShortcutBinding. Registro frontend por feature e contratos backend de busca com limites, cancelamento e debounce. Use Signals para estado local; registre/desregistre handlers por lifecycle. Busca incremental e resultados agrupados, sem carregar tudo em memória.

Mapeie o fluxo de entrada → validação → execução → resultado → persistência/UI e as fronteiras de erro. Defina tipos, estados, invariantes, versionamento, ownership, limites e política de recuperação antes de implementar. Adapte a estrutura à arquitetura real; não introduza classes/crates/diretórios vazios. Quando houver evolução de schema, inclua migration incremental, teste de upgrade, integridade e rollback compatível. Quando houver UI, mantenha HTML/SCSS externos, interfaces em `.model.ts`, ícones existentes, acessibilidade, i18n conforme projeto e estados carregando/vazio/erro/indisponível reais.

## 5. Plano incremental de execução

1. Auditar a implementação e criar a matriz dos requisitos ADV-13-Rxx com referências ao código, testes e fases de origem. Registrar baseline e decisões pendentes.
2. Definir contratos, invariantes e testes de unidade/integração; implementar a menor mudança coerente primeiro. Preservar dados e compatibilidade.
3. Implementar integrações e interface/CLI aplicáveis, incluindo estados de falha, cancelamento, isolamento e persistência. Usar infraestrutura existente.
4. Executar casos de teste específicos abaixo, corrigir regressões e coletar evidências; separar mocks, integração real, QA manual e dados não disponíveis.
5. Atualizar documentação, matriz central, ADRs e instruções dos agentes se necessário. Encerrar com relatório de checkpoint antes da próxima fase.

## 6. Casos de teste e evidências obrigatórias

- **ADV-13-T01:** Ctrl+K abre/fecha, foco retorna, navegação por teclado, IME não dispara atalhos, conflito com A/B e perda de foco.
- **ADV-13-T02:** Busca japonesa/portuguesa, vazia, cancelada, sem resultados, paginação e isolamento por aprendiz.
- **ADV-13-T03:** Comando indisponível não executa; confirmação para ações destrutivas e texto malicioso tratado como texto.
- **ADV-13-T04:** Playwright acessibilidade, responsividade, busca e Quick Dictionary durante emulação.

Para cada caso registre pré-condição, dados/fixture, passos, resultado esperado, resultado real, ambiente, versão e referência de evidência. Adicione casos de regressão para bugs encontrados. Não contabilize skips como passes. Execute quality gates globais proporcionais ao impacto, usando comandos efetivamente existentes.

## 7. Critérios de aceite

- [ ] Registry cobre ações reais com disponibilidade; teclado não interfere com jogo ou edição.
- [ ] Busca isolada, rápida e cancelável; ações executadas pelas fronteiras existentes.
- [ ] Cada requisito Rxx possui teste/evidência ou bloqueio explícito; nenhuma duplicação de funcionalidades existentes.
- [ ] Arquitetura, segurança, desempenho e dados do usuário preservados.
- [ ] Testes impactados executados e resultados registrados, documentação e matriz atualizadas.

## 8. Entregáveis

- Especificação `docs/advanced/specifications/ADV-13.md` (ou localização equivalente já adotada).
- Relatório `docs/advanced/reports/ADV-13.md` seguindo [MODELO-RELATORIO.md](../MODELO-RELATORIO.md).
- Código, testes e fixtures necessários, evidências locais e atualização da matriz central, sem duplicar documentos de EXP/CON.
- ADR quando houver mudança de arquitetura, dependência crítica, formato persistido, licença ou segurança; pendências manuais e externas com procedimento de validação.

## 9. Instrução final

Execute efetivamente ADV-13, não entregue apenas análise. Preserve alterações locais, não realize commits/push/publicação, não simule evidências e não avance automaticamente para outra fase. Classifique o resultado como CONCLUÍDO, PARCIAL ou BLOQUEADO e apresente os requisitos atendidos, testes, limitações e próxima ação.
