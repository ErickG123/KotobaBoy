# KB-EXP-02 — Detecção automática de diálogos

**Tipo:** Fase principal  
**Pré-requisitos:** EXP-00, EXP-01 para eventos de ciclo de vida.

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
- Crie detector orientado a regiões, amostrando snapshots a frequência limitada (configuração inicial 4–8 Hz, medir), não faça OCR por frame. Detecte presença de caixa, variação de pixels/hash perceptual ou máscara e estabilidade por janela temporal configurável. Suporte texto digitado progressivamente, animação de cursor, rolagem, múltiplas páginas, menus e transições. Não confunda animação de fundo com texto.
- Máquina de estados `absent → changing → stable → submitted → cooldown`; inclua debounce, duração máxima de espera e deduplicação por conteúdo/região/sessão. Não perca diálogos rápidos silenciosamente: contador de coalescência e modo manual disponível. Após reset/rewind/troca de jogo, reinitialize detector com nova geração.
- Integre fila de EXP-00 com backpressure; priorize pedido manual sobre automático, limite CPU e memória; não pause jogo automaticamente exceto configuração explícita. Opções por perfil: habilitar, sensibilidade, regiões, janela de estabilidade, ignorar máscaras e pausa de estudo. Fallback manual para jogos desconhecidos.
- UI: status auto/manual, região ativa, ação recapturar/ignorar, thumbnail e texto ligado ao frame. Não reaproveite resultado de outro contexto como diálogo novo; ocorrências distintas podem referenciar mesmo reconhecimento. Instrumente falsos positivos, perdas e latência de detecção.
### Contratos e persistência
`DetectionProfile` com roi em coordenadas nativas, estratégia, thresholds, máscara, versão; `DialogueCandidate` com session/generation/frame/time/region/hash/reason; eventos de candidato e ocorrência. Configuração por hash do jogo com defaults seguros; resultados referenciam captura imutável e origem auto/manual.
### Testes e aceite
Corpus de sequências rotuladas com diálogos estáticos, digitados, piscantes, menus, scroll, fades, sem texto e mudanças rápidas; compare precisão/recall, latência e chamadas OCR/min, documente corpus e não use dados de avaliação para ajustar thresholds finais. Meta inicial em corpus de referência ≥90% precision/recall ou justificar limitações por perfil; zero duplicatas para frame estável, sem fila ilimitada; game loop e áudio continuam. Validar desativação, pedido manual e troca de sessão.

## Entrega e gate de conclusão

- Código funcional integrado aos módulos existentes, contratos tipados, migrações e preferências quando aplicáveis; documentação de uso, limites e recuperação de falhas.
- Testes específicos desta fase e regressões de emulação, arquitetura e segurança aplicáveis; evidências reais e matriz de requisitos atualizada com caminhos e resultados.
- Relatório sugerido: `docs/development/reports/KB-EXP-02-smart-dialogue-detection.md`. Registre as funcionalidades não aplicáveis com justificativa e as bloqueadas com condição de desbloqueio, sem tratá-las como entregues.
- Informe comandos exatos para reproduzir e validar, o status final e quais próximas fases podem avançar com segurança. Não execute a próxima fase automaticamente.

**Inicie agora a auditoria e implementação desta fase.**
