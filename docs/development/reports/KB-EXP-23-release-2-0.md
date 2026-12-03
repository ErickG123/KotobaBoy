# KB-EXP-23 — Release 2.0

**Status: BLOQUEADO — nenhuma release foi criada ou publicada.**

## Build e limites

O bundle Angular production e o binário Tauri Release locked foram gerados localmente e passaram na compilação. Isso não é instalador assinado, pacote validado em máquina limpa, nem artefato publicado. As execuções remotas 47027676080 (`ad38b61`) e 47029529270 (`92f57fe`) falharam em etapas agregadas; runs 47034402097 (`852149d`) e 47039522123 (`623f71b`) passaram até Angular production e falharam na etapa separada `Rust desktop release build`. A API pública só indica exit code 1 e os endpoints de logs respondem 403; a causa exata não foi determinada. Build local e check completo passaram. Após soak inicial com ~7% de underruns, o resampler recebeu compensação limitada e o novo soak de 30 minutos passou com 2,30%. CI verde e QA manual continuam sem evidência.

As fases EXP-20A e EXP-21B/21C permanecem bloqueadas; EXP-19/20/21/21A/22 estão parciais. Release requer fechar gates críticos de dados/restore, QA manual de áudio/OCR/emulador e análise de licenças/NOTICE/SBOM. O usuário deve executar o roteiro QA e registrar resultados antes de reavaliar release.

Nenhuma tag de release, assinatura, atualização ou publicação foi executada nesta fase. Commits de desenvolvimento foram enviados ao branch principal com autorização do usuário.

## Preflight adicional — 2026-12-03

A auditoria de EXP-22/23 encontrou o smoke NSIS do workflow ainda fixado em schema SQLite v5. A aplicação atual migra até v18; sem atualizar a expectativa, o workflow falharia depois de instalar a build embora o banco estivesse correto. `scripts/smoke-nsis-ci.ps1` agora exige schema 18 e presença de `reading_captures`, mantendo as verificações de `dialogs.session_id` e `translations.context`.

Atualização após EXP-21A (2026-12-03): a migração v18→v19 adicionou `reading_positions`. O smoke local do instalador foi ajustado para exigir schema 19 e as duas tabelas de leitura. Parser PowerShell e verificador Python extraído do próprio script passaram contra banco sintético schema 19; o smoke de instalação permanece exclusivo do runner efêmero GitHub Actions.

Prévia local após schema 19: `npm run package` passou e gerou `target/release/bundle/nsis/KotobaBoy_0.1.0_x64-setup.exe` (27,08 MiB), SHA-256 `05BF439FA2633126CD8625E67C6C114F375C990B703CF10D0C1172D38EDB00CB`. Authenticode reportou `NotSigned`. O instalador não foi instalado nem publicado; os recursos OCR/modelo/dados de idioma continuam provisionados separadamente. O smoke de instalação real no runner efêmero e QA de máquina limpa/upgrade seguem pendentes.

Validação local deste ajuste: PowerShell Parser passou; a expressão Python extraída do próprio script passou contra banco SQLite sintético com schema 18 e as três verificações esperadas. O instalador smoke permanece deliberadamente limitado a um runner GitHub Actions efêmero e ainda não foi executado depois dessa alteração. O run remoto deste commit não foi consultado (CLI `gh` indisponível e REST público sujeito a rate limit). A fase segue **BLOQUEADA** para publicação por gates EXP-22, instalação limpa/upgrade, OCR não empacotado, análise legal e assinatura.

`npm run package` passou localmente e gerou `target/release/bundle/nsis/KotobaBoy_0.1.0_x64-setup.exe`, 27,13 MiB, SHA-256 `84654FC9F194E731C73BFCCAD9134407957ECC0A7D318D9265F35A95C9007119`. O inventory contém 1.126 registros, o bundle de notices tem 21 textos SPDX e fonte mGBA pinada; Authenticode reportou `NotSigned`. O pacote é um preview de desenvolvimento local, não foi instalado neste preflight, não contém o worker/modelo OCR nem os dados de idioma e não foi publicado. O executável e seus dados permanecem em `target/` ignorado pelo Git.
