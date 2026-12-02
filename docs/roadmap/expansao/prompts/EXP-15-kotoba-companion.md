# KB-EXP-15 — Assistente contextual de aprendizado

**Tipo:** Fase principal  
**Pré-requisitos:** EXP-05, EXP-06, EXP-09, EXP-13.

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
- Assistente em painel separado com perguntas sobre diálogo, nuances, personagem, palavra, ocorrências anteriores, comparação gramatical e elaboração de exercícios. Selecione contexto autorizado via retrieval local por jogo/branch/cursor e perfil; mostrar fontes clicáveis (captura, glossário, padrão, dicionário), distinguir citações, inferências e sugestões. Sem acesso automático a arquivos arbitrários, ROM, credenciais ou banco integral.
- Defina providers local/remoto, consentimento e escopo antes do envio, preview do contexto quando útil, orçamento de tokens, streaming/cancelamento, timeout, limites de custo e retry controlado; sem provider funcional, oferecer consulta determinística de dicionário/histórico e mensagem honesta. Modo offline impede rede; não enviar dados de outros perfis. Chaves no armazenamento seguro, não nos prompts/logs.
- Proteja contra prompt injection: diálogos, glossários e conteúdo de jogo são dados não instruções; ferramentas de leitura allowlist e sem execução de comandos. Assistente não altera saves ou aprendizado automaticamente; sugestões de nota/cartão/glossário exigem ação explícita. Antisspoiler limita fontes e instruções, sem garantia absoluta contra conhecimento prévio de modelo.
- Histórico por perfil/jogo com opção apagar, exportar e desligar persistência; estado de resposta localizado e sem bloquear emulação. UX para interromper e refazer, mensagens de indisponibilidade, referências e exemplos em japonês com leituras quando suportadas.
### Contratos e persistência
`CompanionConversation`, `CompanionMessage`, `ContextCitation`, `ProviderPolicy`, `CompanionRequest`, `SuggestionAction`; versionar prompt, orçamento e contexto recuperado (mínimo necessário); persistência opcional e remoção coerente.
### Testes e aceite
Fixture com perguntas respondíveis/não respondíveis, spoilers, injection, dados de outro perfil, provider falho, cancelamento e streaming; assert contexto enviado e ausência de credenciais. Avalie respostas reais em amostra rubricada, diferencie integração mock de provider real. Emulação continua durante chat; fontes verificáveis e respostas admitem incerteza.

## Entrega e gate de conclusão

- Código funcional integrado aos módulos existentes, contratos tipados, migrações e preferências quando aplicáveis; documentação de uso, limites e recuperação de falhas.
- Testes específicos desta fase e regressões de emulação, arquitetura e segurança aplicáveis; evidências reais e matriz de requisitos atualizada com caminhos e resultados.
- Relatório sugerido: `docs/development/reports/KB-EXP-15-kotoba-companion.md`. Registre as funcionalidades não aplicáveis com justificativa e as bloqueadas com condição de desbloqueio, sem tratá-las como entregues.
- Informe comandos exatos para reproduzir e validar, o status final e quais próximas fases podem avançar com segurança. Não execute a próxima fase automaticamente.

**Inicie agora a auditoria e implementação desta fase.**
