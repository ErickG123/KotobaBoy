# KB-EXP-20A — Segunda tela e companion mobile

**Tipo:** Fase complementar com gate próprio  
**Pré-requisitos:** EXP-07, EXP-12, EXP-13, EXP-20.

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
- Segunda janela Tauri para painel linguístico: estado sincronizado via contrato/eventos com janela principal, mesma sessão/captureId, sem iniciar core adicional, controlar permissão por janela, minimizar payload e cancelar listeners. Posicionamento por monitor/DPI, restaurar layout quando monitor desconectar; fechar secundária não encerra jogo. Por padrão somente leitura de jogo e controles de estudo; atalhos de emulação permanecem na janela principal.
- Companion mobile para consultar vocabulário, histórico permitido, cartões e revisão offline. Primeiro export/import de pacote portátil versionado e PWA/mobile local com interface responsiva; decidir plataforma conforme repo e testar em dispositivo real ou emulador móvel identificado. Não expor aplicação inteira via LAN. Sincronização opcional local mediante pareamento explícito, autenticação forte e canal protegido, sem portas públicas, sem UPnP e sem segredos em QR persistente; se transporte seguro não for comprovado, limitar a transferência manual e marcar sync bloqueado.
- Sincronize eventos de revisão por id e causalidade, não por last-write-wins em histórico; conflitos de edição explícitos, dedupe, idempotência, timezone e migrações. Nunca transferir ROM, saves, credenciais ou texto não selecionado. Modo offline, revogação de dispositivos, exclusão de perfil e export/import seletivo. Documentar escopo mobile sem emulação.
### Contratos e persistência
`SecondaryWindowState`, `StudyTransferManifest`, `ReviewSyncEvent`, `DevicePairing`, `SyncConflict`; versão/schema, integridade, identificação do perfil e política de merge. Reutilizar EXP-20 e Content Source API quando disponível.
### Testes e aceite
Dois monitores ou simulação documentada, DPI, fechamento/reabertura, stale events, alteração de sessão, export/import offline, revisões concorrentes, duplicatas, relógio incorreto, pacote inválido, perfil errado e revogação. Testar mobile real quando disponível e não declarar pareamento seguro sem evidência. Manter alternativa manual funcional.

## Entrega e gate de conclusão

- Código funcional integrado aos módulos existentes, contratos tipados, migrações e preferências quando aplicáveis; documentação de uso, limites e recuperação de falhas.
- Testes específicos desta fase e regressões de emulação, arquitetura e segurança aplicáveis; evidências reais e matriz de requisitos atualizada com caminhos e resultados.
- Relatório sugerido: `docs/development/reports/KB-EXP-20A-second-screen-mobile.md`. Registre as funcionalidades não aplicáveis com justificativa e as bloqueadas com condição de desbloqueio, sem tratá-las como entregues.
- Informe comandos exatos para reproduzir e validar, o status final e quais próximas fases podem avançar com segurança. Não execute a próxima fase automaticamente.

**Inicie agora a auditoria e implementação desta fase.**
