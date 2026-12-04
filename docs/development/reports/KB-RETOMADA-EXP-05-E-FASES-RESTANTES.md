# Retomada EXP-05 e fases restantes — checkpoint 2026-12-03

## Resultado desta retomada

Foi concluída a integração EXP-12A: tentativas salvas de caligrafia agora geram exposição `writing` no EXP-08 (sem acerto inventado), exclusão sincronizada, cartão editável por perfil e migration SQLite v23→v24. Foi adicionada regressão de migration/storage e atualizados o smoke NSIS e os documentos de estado/QA.

As fases existentes EXP-13 a EXP-21A foram auditadas e revalidadas após schema v24; relatórios, status, acceptance matrix, QA e pendências registram evidências correntes. EXP-21B/21C mantêm bloqueio por licença, ABI/firmware e fixtures autorizadas. EXP-22/23 mantêm gates humanos/remotos; não houve instalação/publicação.

## Validações observadas

- `npm run check`: PASS — doctor; 182 arquivos TypeScript; arquitetura 9/9; Angular 164/164; Prettier/ESLint; rustfmt/Clippy; workspace Rust. Três integrações live opcionais foram ignoradas por dependência de serviços/modelos locais.
- `npm run build`: PASS — Angular production e Tauri/Cargo desktop Release locked.
- Aviso de build: `emulator.page.scss` 11,63 KiB para budget de 8 KiB.
- `cargo test -p kotobaboy-storage --locked`: PASS 46/46, incluindo migration v23→v24, preservação de eventos/tentativas, exposição `writing`, ausência de correctness e exclusão sincronizada.
- `git diff --check`: PASS nos checkpoints.
- Parser PowerShell de `scripts/smoke-nsis-ci.ps1`: PASS; o script exige schema 24 e `writing`. Smoke de instalação NSIS não foi executado.
- CI: `.github/workflows/windows.yml` cria `target/third-party-resources` antes de `cargo build -p kotobaboy-desktop --release --locked`, conforme `tauri.conf.json`. `Test-Path` local deu True e o build Release local passou. Não houve Actions remoto após a correção, então CI não está declarado verde.

## Commits criados nesta retomada

- `b737486` feat(study): integrate handwriting with study evidence
- `1ba79d6` docs(timeline): revalidate adventure timeline audit
- `1a556c0` docs(recommendations): revalidate game difficulty phase
- `7461a66` docs(companion): revalidate offline assistant phase
- `591e660` docs(developer-studio): revalidate inspection limits
- `ee5cbb0` docs(components): revalidate read-only inventory
- `a1c8d5a` docs(extensions): revalidate plugin security boundary
- `7ddd6df` docs(analytics): revalidate event-based metrics
- `c55275a` docs(backup): revalidate database recovery scope
- `778ebd3` docs(companion): revalidate mobile transfer boundaries
- `cded785` docs(readers): revalidate reading and console gates
- `2fd7f2a` docs(ci): verify Tauri Release resource fix
- `d32a3a5` docs(release): preserve current blocked release gates

## Pendências e próximos passos

1. Depois de push autorizado por credencial com escrita, inspecionar Actions no novo commit. Conferir especificamente `Rust desktop release build` e a anotação sanitizada se falhar. Não repetir push enquanto permanecer a recusa HTTP 403 previamente registrada.
2. Executar smoke NSIS no runner e QA manual em desktop instalado: áudio audível na build atual, OCR/WebView, DPI/monitores, teclado/leitor de tela, instalação limpa/upgrade, backup/restore/recovery e responsividade. O guia `docs/qa/KotobaBoy-uso-e-roteiro-de-QA.md` contém passos por fase.
3. Completar benchmark pareado e requisitos EXP-22 antes de reavaliar EXP-23. Não criar tag/release nem anunciar suporte a SNES/DS ou plugins executáveis.
4. Pendências de produto: EXP-13 screenshots/save-rewind/branches/restauração segura; EXP-14 dados/snapshots; EXP-15 provider e persistência; EXP-16 APIs seguras do core; EXP-17 catálogo confiável; EXP-18 sandbox; EXP-19 tempo/fuso; EXP-20 portable/offline/retention; EXP-20A transporte/merge desktop; EXP-21A QA físico. Os critérios e desbloqueios estão nos relatórios individuais.

## Próximo prompt de retomada

`docs/roadmap/expansao/prompts/RETOMADA-EXP-05-E-FASES-RESTANTES.md`, usando este relatório e o estado atual de `docs/development/status.md`, `docs/development/acceptance-matrix.md`, `docs/roadmap/expansao/PENDENCIAS.md` e `docs/qa/KotobaBoy-uso-e-roteiro-de-QA.md`. O diretório de trabalho deve estar limpo; verificar `git status` antes de continuar.

Sem push, tag, release ou instalador publicado nesta retomada.

## Continuação — EXP-13 sessões e revalidação — 2026-12-03

A EXP-13 agora persiste início/fim de sessão por carregamento de ROM (schema v24→v25), fecha a sessão anterior ao trocar ROM e encerra a sessão ativa ao fechar a janela principal. Diálogos e contexto da história usam o ID de sessão de jogo; remoção do item da biblioteca preserva a linha do tempo e desvincula só o hash. O script de smoke NSIS foi atualizado para schema v25.

- `npm run check`: PASS — arquitetura 182 TypeScript/9 regras; Angular 164/164; lint, Prettier, rustfmt, Clippy e testes Rust do workspace. Dois testes live Ollama foram ignorados por dependerem de serviço/modelo local.
- `npm run build`: PASS — Angular production e `cargo build -p kotobaboy-desktop --release --locked`. `target/third-party-resources` existia durante o build e o erro de recurso do log original não se repetiu. Aviso SCSS: 11,63 KiB/8 KiB.
- Testes focalizados: storage 48/48; desktop Tauri 26/26; `cargo check -p kotobaboy-desktop --locked` PASS; parser PowerShell do smoke NSIS PASS; `git diff --check` PASS.
- Regressão de ordenação: em empate de segundo, a timeline descendente coloca encerramento antes do início; teste `adventure_sessions_are_atomic_ordered_and_have_explicit_end_events` PASS.
- CI remoto segue sem validação após a alteração; smoke NSIS instalado, instalação limpa/upgrade e QA de ciclo de sessão permanecem pendentes. EXP-13 PARTIAL; EXP-22 PARTIAL; EXP-23 BLOCKED.

Commit local desta continuação: `ad0bde2 feat(timeline): record play session lifecycle`.

As outras fases revalidadas continuam como descrito acima. EXP-21B/21C dependem de licença, ABI/firmware e fixtures autorizadas; gates de instalação, dispositivo, revisão legal e Actions dependem de runner/credenciais e execução humana. Não houve push, pacote publicado, tag ou release.
