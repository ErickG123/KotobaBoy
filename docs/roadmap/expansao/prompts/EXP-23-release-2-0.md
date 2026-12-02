# KB-EXP-23 — Release, empacotamento e distribuição

**Tipo:** Fase principal  
**Pré-requisitos:** EXP-22 aprovado para escopo declarado; demais fases selecionadas comprovadas.

## Objetivo
Implementar e validar o escopo descrito abaixo no repositório existente, com integração funcional, documentação e evidências reais. Não entregar apenas propostas.

## Instruções obrigatórias para execução pelo Codex

Trabalhe na raiz do repositório KotobaBoy existente (Angular/TypeScript strict/SCSS, Tauri 2, Rust/Cargo Workspace, mGBA, SQLite e worker Python quando aplicável). O prompt é uma especificação de evolução, não afirma que os módulos já existem. Leia AGENTS.md, instruções locais, `.agents/`, ADRs, relatórios das fases anteriores, scripts e manifests. Registre `git status` e preserve alterações locais. Verifique pré-requisitos e rastreie os requisitos desta fase na matriz do pacote; adapte nomes e caminhos à estrutura real. Se uma capacidade já estiver implementada e comprovada, reutilize e teste; se parcial, complete; se ausente, implemente; se bloqueada, explique e não simule. Não crie scaffolds vazios ou refatore módulos alheios sem justificativa.

- Angular feature-based: HTML em `.component.html`, estilos próprios em `.component.scss`, sem template/styles inline em TS; interfaces de produção exclusivamente em `.model.ts`, exceções geradas/`.d.ts` justificadas; contratos e aliases semânticos, TypeScript strict, sem `any` para contornar erros. Componentes delegam I/O a serviços/adapters. Core/shared não importam features. Sem emojis na UI, preserve tokens do Design System e acessibilidade (teclado, foco, contraste, estados reais).
- Rust: mantenha mGBA como motor de GB/GBC/GBA, FFI encapsulada e invariantes de `unsafe` documentadas; verifique APIs na revisão efetiva antes de codificar. Owner thread do core, snapshots independentes, locks curtos, sem I/O/inferência/SQL no loop ou callback de áudio; filas e caches limitados, cancelamento, timeout, shutdown e isolamento por sessão. Python com dependências travadas e worker persistente quando apropriado. Não introduza novos frameworks ou providers sem necessidade.
- Local-first e privacidade: dados por perfil, rede desativável, consentimento explícito para providers externos, nenhum segredo no frontend/logs, nenhum envio de ROM/saves/screenshots ou histórico completo por padrão; verificar licenças de código, dados, modelos e assets. Somente ROMs homebrew/fixtures autorizadas ou arquivos locais legalmente fornecidos. Não baixar/distribuir ROMs/BIOS proprietárias. Imports/downloads validados, operações destrutivas com confirmação/backup, migrações testadas e reversibilidade quando viável.
- Não invente métricas, confiança de OCR, dados de estudo ou classificações oficiais JLPT; use estados desconhecido/indisponível e fontes reais. IA é apoio, não autoridade. Não remova testes, desabilite lint, force downgrade global ou declare CI remoto verde sem execução. Não faça commits, pushes, tags, releases públicas ou instalações privilegiadas sem autorização aplicável.

### Fluxo de entrega
1. Inventário: identifique arquivos, módulos, contratos, dependências, testes e baseline; reproduza problemas e indique hipóteses versus evidência. Registre plano curto e dependências efetivas.
2. Especifique alterações (estado, invariantes, schema/migração, mensagens de erro, UX e testes), implemente incrementalmente, mantendo contratos existentes ou migração documentada. Atualize documentação e regras de agentes apenas se necessário; regras essenciais também devem ser verificáveis por lint/AST/testes.
3. Execute comandos reais definidos pelo repo. Quando aplicável: lint/architecture e typecheck Angular, unit/E2E, build frontend, `cargo fmt --all -- --check`, `cargo clippy --workspace --all-targets --locked -- -D warnings`, `cargo test --workspace --locked`, testes Python e build Tauri/native. Ajuste features compatíveis; não trate comando ilustrativo como script existente. Valide desktop real e diferencie mocks, testes locais e CI remoto. Use imagens/ROMs de teste legais; não envie dados privados em evidências.
4. Produza relatório em caminho coerente com a convenção existente (sugestão abaixo), com arquivos alterados, requisito → implementação → teste/evidência, comandos e códigos de saída, limitações, decisões, migrations, pendências, rollback e status `CONCLUÍDO`, `PARCIAL` ou `BLOQUEADO`. Só marque CONCLUÍDO se todos os requisitos obrigatórios aplicáveis tiverem evidência. Em caso de blocker, conclua partes independentes seguras e não avance dependentes sem aprovação técnica. Não invente execução.

## Especificação específica da fase

### Especificação e implementação
- Audite funcionalidades comprovadas e defina escopo de release real (versão 2.0 proposta, não forçar semver se repo indicar outra). Core GB/GBC/GBA, aprendizado e recursos opcionais claramente discriminados. Não anunciar suporte a consoles, extensões ou providers não validados. Se escopo requerido estiver parcial, preparar release candidate, não declarar release pronta.
- Gere instalador Tauri Windows x64 com WebView2/pré-requisitos, mGBA e dependências nativas corretas, runtime/sidecar OCR conforme EXP-17, bases/modelos opcionais com integridade e licenças. Teste em perfil/máquina limpa sem toolchain dev, instalar, abrir, importar ROM legal, áudio, OCR, dicionário, offline, backup/restore, upgrade e desinstalação preservando dados por padrão. Não empacotar ROMs/BIOS proprietárias, tokens ou dados pessoais.
- Versionamento consistente npm/Cargo/Tauri, changelog, release notes pt-BR, manual do usuário, quickstart, troubleshooting (áudio, OCR, modelos, CMake/Ninja dev), política de privacidade, licenças/NOTICE e SBOM. Cumpra obrigações reais mGBA e demais dependências; revisar licenças de datasets/modelos e distribuir só o permitido. Documente formatos de backup e compatibilidade de save state.
- CI de artefatos reproduzíveis com hashes, assinatura se credenciais autorizadas existirem, provenance e validação. Atualizações somente canal confiável e consentimento; se updater implementado, validar assinatura, rollback e não substituir recursos em uso. Sem certificados fake; instalador sem assinatura identificado. Não publicar releases, tags, commits ou pushes sem autorização expressa.
### Contratos e entregáveis
Manifesto de release com versão, plataforma, commit, dependências, hashes, licenças, resultados de smoke, limites conhecidos, links de documentação e status de assinatura. Checklist de release e plano rollback/restore, matriz final de funcionalidades e pendências por prioridade.
### Testes e aceite
Instalação limpa e upgrade de versão anterior real/sintética representativa, rollback de migração quando suportado, assinatura/hash, execução offline, desinstalação segura, fluxo de emulação+OCR+estudo e retenção de dados. Gate: EXP-22 sem bloqueadores críticos e aceite comprovado de escopo; caso contrário classificar parcial/bloqueado e não publicar. Evidência remota separada de local.

## Entrega e gate de conclusão

- Código funcional integrado aos módulos existentes, contratos tipados, migrações e preferências quando aplicáveis; documentação de uso, limites e recuperação de falhas.
- Testes específicos desta fase e regressões de emulação, arquitetura e segurança aplicáveis; evidências reais e matriz de requisitos atualizada com caminhos e resultados.
- Relatório sugerido: `docs/development/reports/KB-EXP-23-release-2-0.md`. Registre as funcionalidades não aplicáveis com justificativa e as bloqueadas com condição de desbloqueio, sem tratá-las como entregues.
- Informe comandos exatos para reproduzir e validar, o status final e quais próximas fases podem avançar com segurança. Não execute a próxima fase automaticamente.

**Inicie agora a auditoria e implementação desta fase.**
