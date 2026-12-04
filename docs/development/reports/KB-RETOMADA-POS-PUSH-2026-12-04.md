# Retomada pós-push — 2026-12-04

## Estado ao criar este checkpoint

A branch local `main` tinha 25 commits à frente de `origin/main`, com a árvore de trabalho limpa. A solicitação atual autoriza enviar os commits ao GitHub, embora uma tentativa anterior tenha recebido HTTP 403. Esta retomada registra as pendências para o próximo ciclo; o commit que inclui este relatório ainda será acrescentado antes do push.

Não foram executados build, testes nem outras validações nesta retomada, conforme solicitado.

## Pendências

- [x] Consultar o GitHub Actions depois do push e verificar especificamente `Rust desktop release build`.
- [x] Confirmar build/instalação smoke NSIS automatizados no runner; startup x64, recursos legais e schema SQLite v25 foram validados.
- [ ] Executar instalação limpa/upgrade e QA manual local em desktop instalado, incluindo áudio audível, OCR/WebView, DPI, acessibilidade, backup/restore e responsividade.
- EXP-13 continua parcial: faltam eventos de screenshot/save/rewind, branches, restauração segura e QA de ciclo de sessão.
- EXP-14 a EXP-21A têm pendências de produto ou QA descritas nos relatórios de cada fase. EXP-21B/21C permanecem bloqueadas até revisão legal/licenciamento, ABI/firmware e fixtures autorizadas.
- EXP-22 permanece parcial por QA manual/hardware, instalação limpa/upgrade e benchmark pareado. O CI remoto e o smoke NSIS isolado do runner foram aprovados no follow-up abaixo. EXP-23 permanece bloqueada até os gates de release, assinatura/revisão legal e QA.

## Próxima retomada

Na próxima rodada, seguir as condições de desbloqueio em `docs/roadmap/expansao/PENDENCIAS.md`, `docs/development/acceptance-matrix.md` e `docs/qa/KotobaBoy-uso-e-roteiro-de-QA.md`: concluir QA local/físico e instalação limpa/upgrade, implementar trabalho de produto ainda pendente em EXP-13 a EXP-21A e manter EXP-21B/21C bloqueadas até haver licença/ABI/firmware/fixtures autorizados. O CI está verde especificamente para o SHA `a0dc683dee1a0a66b3053246515e46cdcc6e0ce8`; isso não significa release aprovada.

## Follow-up pós-push — 2026-12-04

## Continuação local — eventos de emulação EXP-13 (2026-12-04)

Após o follow-up remoto, foi fechada uma lacuna independente da EXP-13: screenshot, save slot e rewind passam a registrar metadados locais na timeline vinculados à sessão ativa. A migration v25→v26 cria a tabela emulator_timeline_events; a timeline exibe e exporta os novos eventos. Imagens e bytes de save state permanecem nos armazenamentos existentes, sem links de mídia, branches, snapshots navegáveis ou replay.

Validações observadas nesta continuação:

- cargo test -p kotobaboy-storage --locked: 49/49.
- cargo check -p kotobaboy-desktop --locked: passou.
- npm run check: passou; arquitetura 9/9, Angular 164/164, lint/formato, rustfmt, Clippy e testes workspace. Três integrações opcionais live de OCR/Ollama foram ignoradas.
- npm run build: passou com Angular production e Cargo/Tauri Release locked. Aviso conhecido de SCSS do emulador: 11,63 KiB para budget de 8 KiB.
- Parser PowerShell de scripts/smoke-nsis-ci.ps1: passou; o smoke agora exige schema v26.
- git diff --check: passou após a atualização dos documentos.

O run Actions 47318048867 continua válido para o SHA a0dc683 e schema v25; não cobre esta alteração v26. Ela ainda não foi enviada ao remoto nem tem smoke NSIS remoto. O filtro e agrupamento por sessão foram implementados em etapa subsequente; QA visual/físico, instalação limpa/upgrade, branches, snapshots/restauração segura e EXP-14 a EXP-21A continuam pendentes. EXP-21B/21C continuam bloqueadas; EXP-22 parcial e EXP-23 bloqueada.

Os arquivos de implementação e documentos desta continuação permanecem modificados localmente, sem commit. O prompt preparado para a próxima sessão é docs/roadmap/expansao/prompts/RETOMADA-POS-PUSH-EXP-13-E-FASES-RESTANTES-2026-12-04.md.

No início deste follow-up, o worktree estava limpo e `main`/`origin/main` apontavam para `a0dc683` (`git rev-list --left-right --count origin/main...main` = `0 0`). O GitHub Actions [Windows validation run 47318048867](https://github.com/ErickG123/KotobaBoy/actions/runs/47318048867) concluiu `success` para esse SHA.

Evidências inspecionadas no job `validate`:

- `Rust desktop release build`: `success`, finalizou o perfil `release` otimizado em 7m30s; a etapa posterior de rustfmt/Clippy e os testes do workspace também passaram.
- `Build desktop package with legal notices and source`: `success`.
- `Install package and smoke-test desktop startup`: `success`; instalador x64 foi instalado em um diretório temporário isolado do runner, o aplicativo iniciou e o script confirmou recursos legais e schema v25 (incluindo sessão de aventura, exclusão de evidência e dimensão de escrita).
- O run integral ficou verde. Houve aviso de depreciação de actions que ainda usam Node 20; não afetou a execução.

Não foi necessário repetir build/testes locais: o Actions deste SHA executou a pipeline completa e publicou evidência do smoke isolado. Também não baixei nem instalei o pacote no desktop local. O smoke do runner não é aceitação física: áudio audível, controles/dispositivo desconectado, OCR/WebView durante gameplay, DPI/múltiplos monitores, teclado/leitor de tela, backup/restore real, instalação limpa/upgrade local e benchmark pareado continuam pendentes. EXP-13 segue parcial; EXP-14 a EXP-21A mantêm as lacunas dos relatórios individuais; EXP-21B/21C continuam bloqueadas. EXP-22 permanece parcial e EXP-23 bloqueada. Os registros associados foram atualizados em `status.md`, acceptance matrix, `PENDENCIAS.md`, `KB-EXP-22-quality-assurance.md` e `KB-EXP-23-release-2-0.md`.
