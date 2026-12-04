# KB-EXP-23 — Release 2.0

**Status: BLOQUEADO — nenhuma release foi criada ou publicada.**

## Build e limites

O bundle Angular production e o binário Tauri Release locked foram gerados localmente e passaram na compilação. Isso não é instalador assinado, pacote validado em máquina limpa, nem artefato publicado. As execuções remotas 47027676080 (`ad38b61`) e 47029529270 (`92f57fe`) falharam em etapas agregadas; runs 47034402097 (`852149d`) e 47039522123 (`623f71b`) passaram até Angular production e falharam na etapa separada `Rust desktop release build`. A API pública só indica exit code 1 e os endpoints de logs respondem 403; a causa exata não foi determinada. Build local e check completo passaram. Após soak inicial com ~7% de underruns, o resampler recebeu compensação limitada e o novo soak de 30 minutos passou com 2,30%. CI verde e QA manual continuam sem evidência.

As fases EXP-20A e EXP-21B/21C permanecem bloqueadas; EXP-19/20/21/21A/22 estão parciais. Release requer fechar gates críticos de dados/restore, QA manual de áudio/OCR/emulador e análise de licenças/NOTICE/SBOM. O usuário deve executar o roteiro QA e registrar resultados antes de reavaliar release.

Nenhuma tag de release, assinatura, atualização ou publicação foi executada nesta fase. Commits de desenvolvimento foram enviados ao branch principal com autorização do usuário.

## Prévia local atualizada após EXP-20A — 2026-12-03

`npm run package` passou com o código da janela companion e geometria local persistida. Gerou `target/release/bundle/nsis/KotobaBoy_0.1.0_x64-setup.exe`, 29.41 MiB (30,843,626 bytes), SHA-256 `444115D371E35A2A62DC21E7E3AD76C04BD9667F289C593636782BF78A1BD59C`; Authenticode retornou `NotSigned`. O inventário contém 1,140 dependências bloqueadas, 21 textos SPDX e fonte mGBA pinada. O instalador permanece local, não instalado, enviado ou publicado. Esta compilação não substitui smoke de instalação limpa/upgrade, CI remoto ou QA manual, e não altera o gate **BLOQUEADO**.

Prévia posterior ao TTS local e integração de cartões do leitor: `npm run package` passou e gerou o alvo de 29.40 MiB (30,830,417 bytes), SHA-256 `1739300820C2EAFCC68BBE60F9F13B5FB990DEDD7C5449023BDD67085E8DFDDC`, Authenticode `NotSigned`. Não instalada, enviada ou publicada. QA de áudio local e instalação continua pendente.

## Preflight adicional — 2026-12-03

A auditoria de EXP-22/23 encontrou o smoke NSIS do workflow ainda fixado em schema SQLite v5. A aplicação atual migra até v18; sem atualizar a expectativa, o workflow falharia depois de instalar a build embora o banco estivesse correto. `scripts/smoke-nsis-ci.ps1` agora exige schema 18 e presença de `reading_captures`, mantendo as verificações de `dialogs.session_id` e `translations.context`.

Atualização após EXP-21A (2026-12-03): a migração v18→v19 adicionou `reading_positions`. O smoke local do instalador foi ajustado para exigir schema 19 e as duas tabelas de leitura. Parser PowerShell e verificador Python extraído do próprio script passaram contra banco sintético schema 19; o smoke de instalação permanece exclusivo do runner efêmero GitHub Actions.

Prévia local após schema 19: `npm run package` passou e gerou `target/release/bundle/nsis/KotobaBoy_0.1.0_x64-setup.exe` (27,13 MiB), SHA-256 `A5972FE146261EFA94C8D6EC277AB986425197B9551805764586DB75D6F019C6`. Authenticode reportou `NotSigned`. O instalador não foi instalado nem publicado; os recursos OCR/modelo/dados de idioma continuam provisionados separadamente. O smoke de instalação real no runner efêmero e QA de máquina limpa/upgrade seguem pendentes.

Atualização EXP-06 (2026-12-03): schema atual avançou para v21 com `knowledge_assertion_revisions`; `scripts/smoke-nsis-ci.ps1` agora exige schema v21 e a tabela de revisões, além das tabelas de leitura. `npm run check` e `npm run build` passaram após a migration. O parser PowerShell do smoke passou; instalação no runner GitHub não foi executada, portanto o smoke e CI remoto permanecem pendentes.

Validação local deste ajuste: PowerShell Parser passou; a expressão Python extraída do próprio script passou contra banco SQLite sintético com schema 18 e as três verificações esperadas. O instalador smoke permanece deliberadamente limitado a um runner GitHub Actions efêmero e ainda não foi executado depois dessa alteração. O run remoto deste commit não foi consultado (CLI `gh` indisponível e REST público sujeito a rate limit). A fase segue **BLOQUEADA** para publicação por gates EXP-22, instalação limpa/upgrade, OCR não empacotado, análise legal e assinatura.

`npm run package` passou localmente e gerou `target/release/bundle/nsis/KotobaBoy_0.1.0_x64-setup.exe`, 27,13 MiB, SHA-256 `84654FC9F194E731C73BFCCAD9134407957ECC0A7D318D9265F35A95C9007119`. O inventory contém 1.126 registros, o bundle de notices tem 21 textos SPDX e fonte mGBA pinada; Authenticode reportou `NotSigned`. O pacote é um preview de desenvolvimento local, não foi instalado neste preflight, não contém o worker/modelo OCR nem os dados de idioma e não foi publicado. O executável e seus dados permanecem em `target/` ignorado pelo Git.

Prévia local após o suporte a PDF (2026-12-03): `npm run package` passou com o worker PDF.js, CMaps, fontes padrão e WASM empacotados; instalador NSIS x64 de 29,39 MiB, SHA-256 `13C1BAC1B5CB0922B8A60195111BB5A48AD24988F43CA65EC3478B91D1321DA3`, Authenticode `NotSigned`. O inventário subiu para 1.139 registros, incluindo `pdfjs-dist` 6.5.438, Apache-2.0. Prévia não instalada, enviada ou publicada. Smoke CI, máquina limpa e upgrade seguem pendentes; EXP-23 permanece bloqueada.

Prévia local após o suporte a CBZ (2026-12-03): `npm run package` passou com o inflater fflate; instalador NSIS x64 de 29,47 MiB, SHA-256 `A776F2899A3B5857F57B95B1998A00C589C12BB3696D6870ED8F17F72F53F773`, Authenticode `NotSigned`. O inventário contém 1.140 dependências, incluindo `fflate` 0.8.3 MIT. A prévia não foi instalada, enviada ou publicada. Smoke CI, máquina limpa, upgrade e QA desktop de PDF/CBZ seguem pendentes; EXP-23 continua bloqueada.

## Gate reavaliado após a retomada — 2026-12-03

O estado permanece **BLOQUEADO para publicação**. EXP-21A tem preview local validado, não instalado; EXP-20A só cobre pacote manual de cartões, sem sincronização causal/mobile; EXP-21B/21C não oferecem SNES/DS; EXP-22 ainda depende de QA desktop/áudio/acessibilidade, instalação limpa/upgrade, benchmark pareado e CI remoto. O novo `npm run check` e `npm run build` passaram localmente, sem substituir esses gates. Nenhuma tag, release, assinatura ou publicação foi feita. O preview NSIS documentado anteriormente é unsigned e não instalado/publicado.


Revalidação posterior à tradução local opt-in no leitor: `npm run package` passou e gerou preview NSIS x64 de 29,49 MiB (30.925.205 bytes), SHA-256 `4C4D56C5C86605EC234DF1BE5F8ED6F9DD9DEAAAF583EE706B0C3722FBC41538`, Authenticode `NotSigned`. Não instalado nem publicado. Os gates de CI remoto, QA instalado, atualização/instalação limpa, acessibilidade, benchmark pareado, assinatura e revisão legal seguem pendentes; não houve release/tag.


Nova prévia após companion PWA (2026-12-03): `npm run package` passou e gerou NSIS x64 local de 29,47 MiB (30.905.235 bytes), SHA-256 `93F8A9D20E3368F5426E59977A52F80F262F158202FCE1264B127DEB9A4073E2`, Authenticode `NotSigned`. Não instalada nem publicada. CI remoto, QA em dispositivos/desktop instalado, atualização/instalação limpa, acessibilidade, benchmark, assinatura e revisão legal continuam pendentes; nenhuma release/tag foi criada.

## Prévia local após transferência seletiva de histórico mobile — 2026-12-03

`npm run package` passou após a atualização mobile: preview NSIS x64 `target/release/bundle/nsis/KotobaBoy_0.1.0_x64-setup.exe`, 29,47 MiB (30.904.378 bytes), SHA-256 `CC7C9A47E6FEF620096B70E599B78C76BF5F1FD7155FA0123A100DA27F72679E`, Authenticode `NotSigned`. O artefato permanece local e não foi instalado, enviado ou publicado. A validação de código associada (`npm run check`) passou, mas isso não supre CI Actions verde, smoke de instalação do runner, máquina limpa/upgrade, QA de dispositivo/áudio/acessibilidade, benchmark pareado, assinatura nem revisão legal. EXP-23 continua **BLOQUEADA**; não criar release ou tag.
### Retomada de evidências EXP-08 e CI (2026-12-03)

O schema local avançou para v22 e o smoke NSIS foi atualizado para conferir `learning_events.excluded_at`. `npm run build` passou após a alteração, incluindo Tauri Release locked. A correção do caminho `target/third-party-resources` no workflow está presente, mas não houve execução remota de Actions; o smoke de instalação também não foi executado nesta rodada. Portanto, o gate remoto continua pendente.

### EXP-06 perfis de fala e schema v23 (2026-12-03)

O banco migra aditivamente para schema v23; `scripts/smoke-nsis-ci.ps1` exige `speaker_profiles` e `dialog_speaker_assignments` além dos schemas anteriores. Seu parser PowerShell passou nesta rodada. `npm run check` e `npm run build` passaram localmente. Isso não verifica o smoke do runner NSIS nem o workflow remoto, que seguem pendentes.

## Revalidação final da retomada — 2026-12-03

O estado atual em schema v24 passou `npm run check` e `npm run build`, incluindo o desktop Tauri Release locked. A falha específica de origem de recurso está mitigada no workflow pelo `New-Item` antes do Cargo standalone; o diretório existe localmente. O smoke PowerShell atualizado para schema v24/dimensão `writing` teve seu parser validado anteriormente, mas NSIS não foi instalado nem smoke-testado nesta execução. Nenhum pacote foi regenerado nesta revalidação, portanto hashes de previews anteriores não descrevem este estado.

EXP-23 continua **BLOQUEADA**: EXP-22 não tem CI remoto verde após a correção, QA físico/instalação limpa/upgrade/assinatura/revisão legal e recuperação de backup ainda faltam. Nenhuma release, tag ou publicação foi criada. Próximo gate: executar Actions em um push autorizado e revisar o log sanitizado de `Rust desktop release build`; se passar, concluir smoke NSIS e gates manuais de máquina limpa antes de considerar release candidate.

## Follow-up pós-push — CI verde e smoke NSIS automatizado (2026-12-04)

O GitHub Actions [Windows validation run 47318048867](https://github.com/ErickG123/KotobaBoy/actions/runs/47318048867) para `a0dc683dee1a0a66b3053246515e46cdcc6e0ce8` passou, incluindo `Rust desktop release build`, build do pacote e instalação/smoke NSIS em diretório isolado do runner. O smoke validou startup x64, recursos legais e schema SQLite v25.

Isso fecha os gates de CI remoto e smoke automatizado do runner que estavam pendentes neste relatório. EXP-23 continua **BLOQUEADA**: instalação limpa/upgrade em máquina dedicada, QA desktop/WebView/áudio/acessibilidade/backup, benchmark pareado, assinatura e revisão legal ainda não foram aprovados. Nenhuma release/tag foi criada ou publicada; pacote do runner não foi baixado para instalação no ambiente local.

### Alteração local posterior — schema v26

A continuação local da EXP-13 adiciona metadados de captura/save/retrocesso à timeline. `npm run check` e `npm run build` passam, mas o Actions e o smoke NSIS disponíveis ainda cobrem somente schema v25. A alteração v26 precisa de novo CI e smoke no runner; os gates de máquina limpa/upgrade, QA manual, benchmark, assinatura e legal continuam. Nenhum artefato ou release foi publicado. EXP-23 permanece **BLOQUEADA**.
