# KB-EXP-01 — Experiência avançada de emulação

**Tipo:** Fase principal  
**Pré-requisitos:** EXP-00.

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
- Implemente rewind por snapshots limitados (orçamento em MiB e segundos, periodicidade configurável, buffer circular, compressão fora da thread crítica se viável). Respeite compatibilidade de save state; ao voltar descarte futuro ou crie branch explícito, invalide jobs OCR obsoletos e limpe áudio. Não sobrescreva saves persistentes automaticamente ao navegar no passado; política de commit clara.
- Fast-forward/slow motion configuráveis (ex.: 0,5x/1x/2x/4x), frame advance em pausa com exatamente um frame, política de áudio em velocidades alternativas documentada (mute ou resampling, sem distorção involuntária); não force 60 Hz. Atalhos e controle de estado sem conflito com input de texto, janela desfocada ou gamepad desconectado; liberar teclas presas.
- Save automático de dados de cartucho (SRAM/Flash/EEPROM conforme core), escrita atômica e backup rotativo; separar de save states. Quick resume opt-in com confirmação de compatibilidade de ROM/hash/core/schema; preservar último save válido, proteger contra crash e corrupção. Timeline de slots com thumbnail, nome, data e confirmação de sobrescrita; export/import apenas para formatos suportados.
- Gamepad mapping com captura de botão/eixo, deadzone, conflitos, perfis por jogo/dispositivo e fallback de teclado; persistir preferências sem reinicializar core. Galeria de screenshots com filtros, export local e thumbnails; preservar framebuffer original.
- Filtros pixel-perfect, LCD, CRT, suavização e paletas DMG quando suportadas. Respeitar aspect ratio nativo, escala inteira opcional, não contaminar OCR, screenshot bruto ou dados de core. Mixer por canal somente se core expõe controles reais; documente indisponibilidade. Gravação e cheats em EXP-01A.
### Contratos e persistência
Defina `EmulationCapabilities`, `SpeedMode`, `InputProfile`, `SaveSlot`, `RewindPolicy`, `ScreenshotMetadata` (nomes conceituais); persistência versionada, limites de espaço, paths relativos a diretório de dados e hashes. UI indica funções não suportadas, sem botões falsos.
### Testes e aceite
Testes determinísticos de input, velocidade, um frame, rewind com branch, flush áudio, crash simulado durante escrita, rollback de backup, save incompatível, mudança de jogo e saturação de memória. Valide os três consoles com fixtures legais; benchmark sem OCR e com OCR. Preferências sobrevivem restart; filtros não alteram hash do frame bruto; backups restauráveis. Se o core não oferecer capacidade necessária, registre blocker e não simule.

## Entrega e gate de conclusão

- Código funcional integrado aos módulos existentes, contratos tipados, migrações e preferências quando aplicáveis; documentação de uso, limites e recuperação de falhas.
- Testes específicos desta fase e regressões de emulação, arquitetura e segurança aplicáveis; evidências reais e matriz de requisitos atualizada com caminhos e resultados.
- Relatório sugerido: `docs/development/reports/KB-EXP-01-emulator-experience.md`. Registre as funcionalidades não aplicáveis com justificativa e as bloqueadas com condição de desbloqueio, sem tratá-las como entregues.
- Informe comandos exatos para reproduzir e validar, o status final e quais próximas fases podem avançar com segurança. Não execute a próxima fase automaticamente.

**Inicie agora a auditoria e implementação desta fase.**
