# Governança de Agentes (`.agents/`)

## Descoberta e hierarquia de instruções

1. **Carregamento automático**: `AGENTS.md` na raiz (e `AGENTS.md` locais em `apps/desktop/`, `apps/desktop/src-tauri/` e `crates/`) são descobertos pelo agente conforme o diretório de trabalho.
2. **Leitura obrigatória sob demanda**: Arquivos em `.agents/rules/` e `.agents/workflows/` **não** são carregados automaticamente; devem ser lidos conforme a tabela de seleção do `AGENTS.md` raiz antes de editar código.
3. **Skills**: Arquivos `.agents/skills/<nome>/SKILL.md` possuem frontmatter YAML (`name`, `description`) para descoberta e só devem ser carregados quando a tarefa corresponder ao gatilho.

## Estrutura

- `rules/`: políticas detalhadas por domínio (`angular.md`, `rust.md`, `runtime-and-ffi.md`, `security-and-git.md`, `testing.md`, `playwright.md`).
- `skills/`: procedimentos acionáveis (`angular-feature`, `rust-runtime`, `playwright-e2e`, `release-validation`).
- `workflows/`: fluxos reutilizáveis (`feature-implementation.md`, `bugfix.md`, `quality-assurance.md`).

## Manutenção

- Nunca duplique a mesma regra em dois arquivos; referencie a fonte única.
- Após alterar regras, skills ou `AGENTS.md`, execute `.\scripts\check-governance.ps1`.
