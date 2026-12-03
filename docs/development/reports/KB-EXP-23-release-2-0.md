# KB-EXP-23 — Release 2.0

**Status: BLOQUEADO — nenhuma release foi criada ou publicada.**

## Build e limites

O bundle Angular production e o binário Tauri Release locked foram gerados localmente e passaram na compilação. Isso não é instalador assinado, pacote validado em máquina limpa, nem artefato publicado. As execuções remotas 47027676080 (`ad38b61`) e 47029529270 (`92f57fe`) falharam em etapas agregadas de frontend/build. O workflow agora separa lint, testes, Angular production e Cargo desktop release para localizar a causa; a nova execução depende do push desta fase. Upgrade/rollback e CI verde ainda não têm evidência. O check local completo passou, mas o soak de áudio de 30 minutos falhou por ~7% de underruns, acima do limite de 5%, e deve ser investigado antes da release.

As fases EXP-20A e EXP-21B/21C permanecem bloqueadas; EXP-19/20/21/21A/22 estão parciais. Release requer fechar gates críticos de dados/restore, QA manual de áudio/OCR/emulador e análise de licenças/NOTICE/SBOM. O usuário deve executar o roteiro QA e registrar resultados antes de reavaliar release.

Nenhuma tag de release, assinatura, atualização ou publicação foi executada nesta fase. Commits de desenvolvimento foram enviados ao branch principal com autorização do usuário.
