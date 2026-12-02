# KB-EXP-22 — Consolidação de testes, segurança e desempenho

**Tipo:** Fase principal  
**Pré-requisitos:** EXP-00..21 e adicionais selecionados.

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
- Audite matriz de rastreabilidade item por item. Classifique implementado e comprovado, parcial, bloqueado, não iniciado; não equipare scaffold a entrega. Revise ADRs, AGENTS.md, `.agents/`, regras AST (interfaces em .model.ts), templates/estilos externos, imports/ciclos, FFI unsafe e qualidade Rust/Python. Atualize docs e contratos sem reescrita estética.
- Suites unitárias, integração, contract, E2E Angular e desktop Tauri, smoke mGBA real e fixtures homebrew para GB/GBC/GBA, testes OCR real e providers opcionais com credenciais autorizadas. Separe execução offline obrigatória de integrações opcionais; mocks não provam integração nativa. Testes de regressão para áudio, OCR concorrente, saves, rewind, migrações, backups, antisspoiler, perfis e acessibilidade.
- Benchmark reproduzível com máquina, ROM legal/hash, versão, resolução, sample rate, hardware, duração, número de repetições e warm/cold; p50/p95 frame time, OCR, input/command latency, CPU/RSS, buffer audio/underrun, fila, cache, DB. Sessão prolongada >=30 min quando viável, monitorar leak e orphan. Compare EXP-00; estabelecer budget explícito por hardware, justificar regressões em vez de ocultá-las. CER e detecção em holdout rotulado. Verifique DPI e resolução desktop, focus, teclado e contraste.
- Threat model: IPC Tauri/capabilities/CSP, FFI bounds, snapshots, upload/import/download, zip traversal, secrets, provider data minimization, plugin sandbox, offline enforcement, permissões de microfone, logs e supply chain. Auditar dependências, licenças, lockfiles, checksums e SBOM. Não desabilitar segurança para build.
- GitHub Actions: toolchain compatível/isolada, cache por ABI/core/compiler/lockfiles, lint/architecture, cargo fmt/clippy/test --locked, Python lock e tests, Angular build, native build, packaging smoke; use comandos reais do repo, sem downgrade indiscriminado. Não declare aprovação remota sem execução; não push sem autorização.
### Contratos e evidências
Plano de teste com ID, requisito, fixture, comando, ambiente, resultado, artefato; baseline e budgets versionados, registro de riscos e allowlist de exceções com justificativa e responsável. Redigir logs e não versionar ROM/assets/credenciais.
### Testes e aceite
Todos os gates obrigatórios executados ou explicitamente bloqueados; zero falhas críticas conhecidas, violações arquiteturais não autorizadas ou perda de save. Teste backup/restore e migração com dados sintéticos; compare instalação limpa. Gere matriz atualizada, relatório de benchmarks e lista de riscos para EXP-23. Bloquear release se houver falha crítica de segurança, dados ou runtime.

## Entrega e gate de conclusão

- Código funcional integrado aos módulos existentes, contratos tipados, migrações e preferências quando aplicáveis; documentação de uso, limites e recuperação de falhas.
- Testes específicos desta fase e regressões de emulação, arquitetura e segurança aplicáveis; evidências reais e matriz de requisitos atualizada com caminhos e resultados.
- Relatório sugerido: `docs/development/reports/KB-EXP-22-quality-assurance.md`. Registre as funcionalidades não aplicáveis com justificativa e as bloqueadas com condição de desbloqueio, sem tratá-las como entregues.
- Informe comandos exatos para reproduzir e validar, o status final e quais próximas fases podem avançar com segurança. Não execute a próxima fase automaticamente.

**Inicie agora a auditoria e implementação desta fase.**
