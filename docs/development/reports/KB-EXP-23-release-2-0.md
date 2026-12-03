# KB-EXP-23 — Release 2.0

**Status: BLOQUEADO — nenhuma release foi criada ou publicada.**

## Build e limites

O bundle Angular production e o binário Tauri Release locked foram gerados localmente e passaram na compilação. Isso não é instalador assinado, pacote validado em máquina limpa, nem artefato publicado. As execuções remotas 47027676080 (`ad38b61`) e 47029529270 (`92f57fe`) falharam em etapas agregadas; runs 47034402097 (`852149d`) e 47039522123 (`623f71b`) passaram até Angular production e falharam na etapa separada `Rust desktop release build`. A API pública só indica exit code 1 e os endpoints de logs respondem 403; a causa exata não foi determinada. Build local e check completo passaram. Após soak inicial com ~7% de underruns, o resampler recebeu compensação limitada e o novo soak de 30 minutos passou com 2,30%. CI verde e QA manual continuam sem evidência.

As fases EXP-20A e EXP-21B/21C permanecem bloqueadas; EXP-19/20/21/21A/22 estão parciais. Release requer fechar gates críticos de dados/restore, QA manual de áudio/OCR/emulador e análise de licenças/NOTICE/SBOM. O usuário deve executar o roteiro QA e registrar resultados antes de reavaliar release.

Nenhuma tag de release, assinatura, atualização ou publicação foi executada nesta fase. Commits de desenvolvimento foram enviados ao branch principal com autorização do usuário.
