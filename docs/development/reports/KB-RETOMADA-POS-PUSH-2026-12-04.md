# Retomada pós-push — 2026-12-04

## Estado ao criar este checkpoint

A branch local `main` tinha 25 commits à frente de `origin/main`, com a árvore de trabalho limpa. A solicitação atual autoriza enviar os commits ao GitHub, embora uma tentativa anterior tenha recebido HTTP 403. Esta retomada registra as pendências para o próximo ciclo; o commit que inclui este relatório ainda será acrescentado antes do push.

Não foram executados build, testes nem outras validações nesta retomada, conforme solicitado.

## Pendências

- Consultar o GitHub Actions depois do push e verificar especificamente `Rust desktop release build`, que antes falhou ao não encontrar `target/third-party-resources`. O workflow local prepara esse diretório; o build Tauri Release local passou no checkpoint anterior. Ainda não há evidência de CI remoto verde.
- Executar smoke do instalador NSIS, instalação limpa/upgrade e QA manual em desktop instalado, incluindo áudio audível, OCR/WebView, DPI, acessibilidade, backup/restore e responsividade.
- EXP-13 continua parcial: faltam eventos de screenshot/save/rewind, branches, restauração segura e QA de ciclo de sessão.
- EXP-14 a EXP-21A têm pendências de produto ou QA descritas nos relatórios de cada fase. EXP-21B/21C permanecem bloqueadas até revisão legal/licenciamento, ABI/firmware e fixtures autorizadas.
- EXP-22 permanece parcial até CI, smoke/instalação e benchmark pareado. EXP-23 permanece bloqueada até os gates de release, assinatura/revisão legal e QA.

## Próxima retomada

Retomar pelos resultados do GitHub Actions e seguir as condições de desbloqueio em `docs/roadmap/expansao/PENDENCIAS.md`, `docs/development/acceptance-matrix.md` e `docs/qa/KotobaBoy-uso-e-roteiro-de-QA.md`. Não afirmar CI verde, instalação aprovada nem release até haver evidência correspondente.
