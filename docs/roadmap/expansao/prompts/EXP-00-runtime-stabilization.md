# KB-EXP-00 — Estabilização e inventário do runtime

**Tipo:** Fase principal  
**Pré-requisitos:** Bootstrap existente; nenhum EXP anterior.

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
- Inspecione o repositório real, relatórios KB-00..09, KB-HOTFIX-01, KB-UI-01, KB-ARCH-01 e KB-RUNTIME-01 se existirem; não presuma que foram executados. Classifique cada capacidade da matriz como existente comprovada, parcial, ausente ou bloqueada. Reuse implementações válidas. Registre baseline por console e modos de uso.
- Reproduza falta de áudio e congelamento ao clicar em Ler OCR, distinguindo pausa intencional, UI bloqueada, emulação bloqueada e saturação de CPU. Trace APU → PCM → conversão/resampling → buffer SPSC limitado → callback nativo → dispositivo. Consulte headers e código da revisão mGBA instalada antes de alterar FFI; não invente símbolos. Reuse backend válido ou avalie CPAL. Verifique stream ativo, formato, taxa, canais, volume, mute, samples não silenciosos e dispositivo padrão; falha de áudio não impede jogar.
- Core pertence à thread de emulação; extraia snapshot independente no boundary seguro, solte locks antes de inferência, I/O, SQL ou espera. Worker Python persistente, inicialização assíncrona, modelo carregado uma vez, filas limitadas, stderr drenado, timeout, cancelamento cooperativo ou descarte seguro de resultados; encerramento/restart controlados. Limite threads de inferência por benchmark. Nunca use `async` como substituto de isolamento de trabalho bloqueante.
- Defina clock único de pacing, underrun/overrun, flush no reset/load state/troca de ROM; pause/resume sem áudio antigo. Diferencie captureId/jobId/sessionId/generation; ignore respostas atrasadas e não reative uma pausa manual. Exiba status localizado sem overlay global. Instrumente FPS, frame time, latência de comandos, lock wait, buffer, cold/warm OCR, CPU/RSS e filas.
- Revise bootstrap/doctor/CI para não instalar versões antigas de CMake/Ninja incondicionalmente: prove compatibilidade ou isole versão, não force downgrade global. Valide dependências e builds existentes. Reconcile regras `.agents/`, AGENTS.md e lint estrutural.
### Contratos e persistência
Registre state machine da sessão, dono de cada recurso e shutdown order; catálogo de capacidades por console; contratos atuais de áudio e OCR tipados. Defina esquema de métricas e método de baseline sem gravar texto privado por padrão. Não altere ABI pública sem plano de migração.
### Testes e aceite
ROMs homebrew GB/GBC/GBA, tom conhecido, teste de sink e callback real quando disponível (audição humana se necessário), teste de worker lento com frames/input/áudio concorrentes; clique repetido, reset, troca de ROM, falta de dispositivo, processo Python morto, encerramento e sessão >=15 min quando viável. Compare baseline vs final na mesma máquina; objetivo inicial velocidade nominal ±2% em 1x e sem pausas involuntárias; documente hardware e exceções. Zero violações obrigatórias de arquitetura. Não declare áudio audível apenas por PCM nem CI aprovado sem execução remota. Gate: core estável, OCR real não bloqueante e dependências comprovadas; se falhar, bloqueie expansão dependente.

## Entrega e gate de conclusão

- Código funcional integrado aos módulos existentes, contratos tipados, migrações e preferências quando aplicáveis; documentação de uso, limites e recuperação de falhas.
- Testes específicos desta fase e regressões de emulação, arquitetura e segurança aplicáveis; evidências reais e matriz de requisitos atualizada com caminhos e resultados.
- Relatório sugerido: `docs/development/reports/KB-EXP-00-runtime-stabilization.md`. Registre as funcionalidades não aplicáveis com justificativa e as bloqueadas com condição de desbloqueio, sem tratá-las como entregues.
- Informe comandos exatos para reproduzir e validar, o status final e quais próximas fases podem avançar com segurança. Não execute a próxima fase automaticamente.

**Inicie agora a auditoria e implementação desta fase.**
