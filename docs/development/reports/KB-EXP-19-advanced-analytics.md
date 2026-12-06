# KB-EXP-19 — Analytics avançado

**Status: PARCIAL** — painel implementado com as evidências estruturadas disponíveis. Não foram criadas estimativas para sinais que o runtime não registra.

## Implementação

- Dashboard `/analytics`, filtrado por perfil, janela de 7/30/90/365 dias e SHA-256 opcional de jogo.
- Migração SQLite schema 10 → 11 cria `study_goals`, com alvo diário de 1 a 500 revisões, chave por perfil e exclusão em cascata.
- Agregação determinística por dia UTC das exposições, consultas, ajudas reveladas, respostas, corretas, autoavaliações e revisões SRS. Eventos com `event_id` repetido continuam idempotentes; filtros não cruzam perfis ou jogos.
- Distribuição dos estados qualitativos existentes no projection engine. Exportação explícita local em CSV, JSON ou Markdown, com período, algoritmo, fuso do export e aviso de escopo.
- Capturas de diálogo não vinculadas com segurança ao perfil não entram nos agregados; não se apresenta falta de consulta como compreensão.

## Requisito → evidência

| Requisito | Implementação | Evidência |
|---|---|---|
| Perfil, período e jogo | `analytics.page.ts` e `daily_learning_analytics` | teste `analytics_are_profile_scoped_deduplicated_and_goal_persists_per_profile` |
| Agregados e metas | schema 11 e API de storage | teste acima; migração desde schema 3 validada |
| Export local sob ação | botões CSV/JSON/Markdown na página | build Angular; ainda falta QA manual de arquivo baixado |
| Distinguir fatos de estimativas | contadores de eventos e status de conhecimento separados | rótulos e avisos no painel; métricas indisponíveis declaradas |
| Fuso e DST | cada evento é agrupado em dia UTC; export informa o fuso local do usuário | formato UTC no agregado; conversão diária local não implementada |
| Tendências, tempo ativo, cobertura e autonomia | indisponíveis | não registrados pelas fontes atuais; omitidos sem inventar valores |

## Validação executada

- `cargo test -p kotobaboy-storage --locked analytics_are_profile_scoped_deduplicated_and_goal_persists_per_profile` — passou.
- `npm run check` — passou após atualizar a expectativa de schema 10 para 11: arquitetura 119 arquivos, testes arquiteturais 9/9, Angular 55/55, Rust workspace passou (live OCR/Ollama opcionais ignorados), lint, format, Clippy e rustfmt.
- `npm run build` — passou (Angular production + Tauri release locked). Aviso existente: `emulator.page.scss` excede o budget em 2,72 KiB.

## Limites e recuperação

Sem materialização; consulta SQLite direta é a fonte determinística, então recompute não exige limpeza de cache. Para rollback de aplicação, restaure uma cópia anterior do banco antes de abrir versão antiga: a versão anterior não aceita schema 11. Nenhuma remoção de histórico ou export automático foi adicionada. QA visual, export aberto em app externo e timezone/DST são pendentes para validação humana.

## Follow-up de qualidade

O painel mostra progresso da meta diária com contagem de revisões do dia UTC e redefine o alvo para 10 ao trocar para perfil sem meta salva. Export mantém o Blob por 1 s para permitir início do download no WebView. A versão de schema do manifesto é lida do snapshot, sem número hardcoded. Contagens agregadas saturam em `u32::MAX`, sem wrap.
## Revalidação na retomada — 2026-12-03

A EXP-19 foi revalidada pelo gate completo já executado após schema v24: `npm run check` passou (182 TypeScript, arquitetura 9/9, Angular 164/164 e Rust workspace) e `npm run build` passou (Angular production e Tauri Release locked). A agregação segue baseada em eventos observados e metas; tempo ativo, fusos/DST locais e métricas de compreensão não são coletados e ficam ausentes. A atualização de escrita EXP-08 não é convertida em resposta correta.

EXP-19 permanece **PARCIAL** por falta de métricas de tempo/sessão, calendário local/DST e QA de export/fuso. Nenhuma materialização foi criada sem benchmark que justifique.

## Follow-up — dias locais por perfil (2026-12-06)

A analytics diária agora é particionada em janelas de calendário no fuso configurado no perfil EXP-08. O frontend constrói janelas UTC explícitas para dias civis locais, tolerando transições DST; storage soma eventos e revisões por esses intervalos, sem arredondar timestamps ou inferir tempo ativo. Cobertura: 3 testes Vitest para mudanças DST/fusos e teste Rust para limites/exclusão de fronteira. `npm run check` (Angular 188/188, Rust storage 55/55; validação workspace completa) e `npm run build` passaram; o pacote NSIS foi construído localmente (29,61 MiB, SHA-256 `6E66777294BAE556A2FB1ADBABA6B5F102C1FD10BD7ECB5A4B33F7DD7279E49F`). O teste live real Manga OCR+mGBA+CPAL passou: cold 59.824 ms, warm 483 ms, 58,55 FPS durante cold; em 15 minutos houve 52.338 frames, 1.954 descartes, 227.872 underruns/43.142.016 callbacks (0,53%), fila final 2.136/16.384, monitor de 5.652 amostras, pico combinado cargo/test/Python 819 MiB e CPU 93,23 s. O pacote NSIS local é unsigned e não foi publicado. O Actions [47671468236](https://github.com/ErickG123/KotobaBoy/actions/runs/47671468236) passou instalação/startup e schema 27 no runner efêmero. EXP-19 continua PARCIAL: tempo ativo de jogo/estudo e compreensão não são inferidos; revisão visual de relatórios/export ainda é necessária.
Validação nativa complementar: `ctest --test-dir native/build/mgba-x64-release --output-on-failure` passou (mgba-shim-smoke 1/1).

## Export de relatório — 2026-12-06

A serialização JSON/CSV/Markdown foi extraída para `apps/desktop/src/app/features/analytics/utils/analytics-report.util.ts`, mantendo a ação local nos botões da página. Os três formatos carregam metadados do algoritmo, instante de exportação, perfil, período, fuso e tamanho da amostra; CSV usa escaping RFC 4180 para campos com aspas, vírgulas ou quebras de linha. Markdown inclui totais e uma linha vazia explícita quando não há dias agregados. Não foram adicionados campos de tempo ativo/compreensão sem fonte observável.

Teste focal: `npm --prefix apps/desktop run test -- --watch=false --include=src/app/features/analytics/utils/analytics-report.util.spec.ts` passou (4/4), cobrindo preservação Unicode, metadados, escape CSV, Markdown e amostra vazia. Validação final após a extração: `npm run check` passou (229 arquivos TypeScript no verificador, testes arquiteturais 9/9, Angular 224/224, Rust 134 testes ativos; três integrações live opcionais ignoradas) e `npm run build` passou Angular production/Tauri Release locked. QA de download em WebView e abertura em leitores externos continua manual.
