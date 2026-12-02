# KB-EXP-12 — Exercícios interativos e revisão espaçada

**Tipo:** Fase principal  
**Pré-requisitos:** EXP-07, EXP-08, EXP-09; EXP-11 para exercícios de áudio.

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
- Crie exercícios a partir de frases capturadas e corrigidas: interpretação livre antes de revelar, cloze de partículas/conjugações, sentence builder, leitura de kanji, vocabulário, compreensão contextual e listening/shadowing se TTS pronto. Cada exercício tem objetivo, dificuldade estimada, resposta(s) aceitas, rubrica, explicação, fontes e versão; não criar questão a partir de OCR não revisado sem aviso. Gerador determinístico primeiro, IA opcional para variantes e feedback.
- Avalie respostas objetivas com normalização cuidadosa e alternativas (não aceitar alteração semântica por normalização); em tradução livre, rubrica por sentido, negação, tempo/aspecto, partículas e contexto, aceitar paráfrases. Feedback IA indicado como sugestão, possibilidade de contestar/corrigir, fallback autoavaliação; não usar pontuação automática para afirmações absolutas de fluência.
- Flashcards de palavra, frase, kanji, gramática e áudio; frente/verso, fonte, imagem opcional, exemplo, tags, nota, baralho e dedupe. Evoluir SRS existente ou adotar FSRS com implementação/licença verificada; versão do algoritmo, quatro avaliações, timezone e dia de estudo, intervalos e due dates; não reiniciar histórico ao atualizar. Daily Review baseada em cartões vencidos e sessões recentes, sem adicionar todos os encontros automaticamente. Export Anki (formato suportado com teste de import), CSV/JSON e mídia opcional; respeitar direitos de assets.
- Caderno pessoal e exercícios vinculados à captura; modo estudo não interfere na partida, política de pausa explícita; dificuldade adaptativa via evidência EXP-08, não apenas JLPT. Escrita manual em EXP-12A.
### Contratos e persistência
`ExerciseTemplate`, `ExerciseInstance`, `AnswerRubric`, `Attempt`, `Flashcard`, `ReviewEvent`, `ScheduleState`, `Deck`, `StudySession`; snapshots da resposta correta/rubrica, histórico imutável e reprocessável, índices de vencimento, migration de cartões existentes sem perda.
### Testes e aceite
Casos de paráfrases, negação invertida, partícula alternativa, resposta vazia, ordenação com múltiplas respostas válidas, algoritmo SRS determinístico com relógio controlado, mudança de timezone/DST, revisão duplicada, export/import real quando possível, exclusão de mídia, falha de IA. Resultados alimentam EXP-08 idempotentemente; revisão utilizável offline e sem TTS/LLM; não emitir pontuação inventada.

## Entrega e gate de conclusão

- Código funcional integrado aos módulos existentes, contratos tipados, migrações e preferências quando aplicáveis; documentação de uso, limites e recuperação de falhas.
- Testes específicos desta fase e regressões de emulação, arquitetura e segurança aplicáveis; evidências reais e matriz de requisitos atualizada com caminhos e resultados.
- Relatório sugerido: `docs/development/reports/KB-EXP-12-interactive-exercises.md`. Registre as funcionalidades não aplicáveis com justificativa e as bloqueadas com condição de desbloqueio, sem tratá-las como entregues.
- Informe comandos exatos para reproduzir e validar, o status final e quais próximas fases podem avançar com segurança. Não execute a próxima fase automaticamente.

**Inicie agora a auditoria e implementação desta fase.**
