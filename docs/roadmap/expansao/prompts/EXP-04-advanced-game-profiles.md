# KB-EXP-04 — Perfis avançados, leitura de memória e tiles

**Tipo:** Fase principal  
**Pré-requisitos:** EXP-01, EXP-02, EXP-03.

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
- Evolua Game Profile Studio com CRUD, import/export declarativo, schema versionado, validação, preview e fixture runner. Identifique ROM por SHA-256, console, revisão e opcionalmente game code; não aplicar offsets de outra versão. Perfil desconhecido usa OCR seguro; escolha explícita de perfil e compatibilidade exibida.
- Estratégias `ocr`, `memory`, `tile`, `hybrid`; ordem/fallback, limites de leitura, regiões, tabelas de caracteres, encoding, marcadores de controle e terminadores, paginação, aliases e regras de normalização. Leia memória somente via boundary seguro do core e APIs verificadas, sem ponteiros emprestados ou acesso a endereços não autorizados do host. Leitura por domínio emulado/banco quando disponível; validar ranges, tamanho máximo e limites de execução. Não modificar ROM ou memória nesta fase.
- Text hooks declarativos em pontos observáveis suportados, sem scripts arbitrários por padrão; extrair buffer e decodificar usando tabela do jogo; suportar códigos de controle, quebras de linha, terminadores e erro de byte desconhecido sem inventar caracteres. Se compressão não suportada, fallback e mensagem clara. Tile recognition: snapshots de VRAM/tilemaps/paletas permitidos, reconstrução de glifos e seleção de layouts; não prometer universalidade.
- Studio: seletor de região, inspeção de bytes/tiles, editor de tabela com validação de códigos conflitantes, preview de texto, comparação OCR/memória/tiles e teste de perfil. Integrar detecção automática e OCR Lab. Repositório comunitário de perfis como pacote declarativo com licença, versão, hash, revisão e origem; instalação com consentimento e sem execução de código.
### Contratos e persistência
`GameProfile`, `RomIdentity`, `ExtractionStrategy`, `MemoryRegion`, `CharacterTable`, `TextHook`, `ExtractionResult` com proveniência/confiança quando disponível. Schema JSON e migrações, assinatura/hash e permissões de import. Separar perfil distribuível de ROM/assets proprietários.
### Testes e aceite
Fixture homebrew com encoding não Unicode e controles, revisão incorreta, offsets inválidos, terminador ausente, tiles com paletas distintas e fallback. Fuzz/limites no parser e decoder; compare texto esperado. Pelo menos um perfil real autorizado por método efetivamente suportado; se não houver ROM/fixture disponível, marcar parcial sem inventar compatibilidade.

## Entrega e gate de conclusão

- Código funcional integrado aos módulos existentes, contratos tipados, migrações e preferências quando aplicáveis; documentação de uso, limites e recuperação de falhas.
- Testes específicos desta fase e regressões de emulação, arquitetura e segurança aplicáveis; evidências reais e matriz de requisitos atualizada com caminhos e resultados.
- Relatório sugerido: `docs/development/reports/KB-EXP-04-advanced-game-profiles.md`. Registre as funcionalidades não aplicáveis com justificativa e as bloqueadas com condição de desbloqueio, sem tratá-las como entregues.
- Informe comandos exatos para reproduzir e validar, o status final e quais próximas fases podem avançar com segurança. Não execute a próxima fase automaticamente.

**Inicie agora a auditoria e implementação desta fase.**
