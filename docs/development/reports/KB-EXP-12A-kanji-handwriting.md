# KB-EXP-12A — Treino de escrita de kanji

**Status:** PARCIAL
**Data:** 2026-12-03

## Fonte e licença

Não havia dados de ordem de traços no repositório/base linguística. Foi selecionado o release oficial KanjiVG `r20260714`, archive `kanjivg-20260714-main.zip` (12.650.667 bytes; SHA-256 `b5df6cd2bc249dd49b8041eb99e38ba9f8dc6b9ea57962a80084b4a315d1a7fc`). O projeto upstream declara CC BY-SA 3.0, copyright Ulrich Apel e contribuidores. O pacote de dados permanece fora do Git e do instalador; atribuição, licença, origem, release, hash do arquivo e hash da árvore extraída ficam no manifesto local. KanjiVG indica que a variante `main` contém SVGs não variantes, recomendados para uso geral. [Repositório/README oficial](https://github.com/KanjiVG/kanjivg), [release r20260714](https://github.com/KanjiVG/kanjivg/releases/tag/r20260714), [licença](https://github.com/KanjiVG/kanjivg/blob/master/COPYING).

## Implementação

- `scripts/fetch-language-data.ps1` baixa o asset com tamanho/hash fixados, extrai apenas nomes que correspondem a `kanji/<hex>.svg`, limita 6.000–8.000 arquivos, 256 KiB por SVG e 128 MiB totais, bloqueia escape de diretório e calcula hash determinístico da árvore.
- `tools/import-language-data.py` confere release, hash fixado, contagem (6.703) e hash da árvore antes da importação. Descarta a declaração XML/comentários/DOCTYPE upstream, parseia o elemento `<svg>` localmente e só conserva paths numerados com `d` em alfabeto restrito, ordem, tipo e viewBox. A base linguística recebe `kanji_strokes`; não há raw SVG, script ou URL no payload importado.
- `LanguageDatabase` faz consulta tipada opcional. Bases antigas sem `kanji_strokes` respondem “indisponível” sem quebrar consulta de kanji.
- `/kanji-handwriting` consulta um caractere Han, mostra ordem, contagem, leitura e significados PT disponíveis no KANJIDIC2. O canvas mantém coordenadas normalizadas independentes de tamanho/DPI e recebe mouse/caneta/toque. Há guia, desfazer, limpar, comparação e demonstração que termina sem animação quando `prefers-reduced-motion` está ligado.
- O retorno explica que é apenas aproximação. Compara contagem e sequência, direção dos endpoints e distância geométrica simétrica com tolerância normalizada 0,12 (até 0,18 nos endpoints); não é reconhecimento universal de caligrafia.

## Requisito → evidência

| Requisito | Implementação | Evidência |
|---|---|---|
| Dataset autorizado e importação offline | KanjiVG pinned e convertido para JSON local SQLite | fetch real verificou archive; import completo abaixo |
| Paths vetoriais sem script/URL | importador só conserva dados de traço; parser pula DOCTYPE e valida a sintaxe de `d` | `tools/tests/test_kanjivg_import.py` |
| Mouse/caneta/toque, escala e feedback | canvas com pointer events, posições normalizadas, ResizeObserver/DPI e utilitário geométrico | `handwriting.util.spec.ts` cobre escala, direção, geometria e quantidade; QA de caneta/touch real pendente |
| Ordem, direção, leitura e significado | referência de traços e resumo KANJIDIC2 | consulta real de exemplo: 日=4, 月=4, 人=2; leituras/glossas dependem da entrada local |
| Variantes, caderno e flashcards | Nao implementado | pendente |

## Validação executada

- `.\scripts\fetch-language-data.ps1 -WhatIf`: passou; confirmou downloads/extratos planejados.
- `.\scripts\fetch-language-data.ps1`: passou, baixou e verificou o release fixado e extraiu 6.703 SVGs. A hipótese inicial de pelo menos 8.000 foi corrigida após o asset oficial revelar contagem de 6.703; nenhum arquivo parcial foi importado.
- `python -m unittest tools.tests.test_kanjivg_import -v`: 3/3 passaram (DOCTYPE descartado, sequência e nome de traço, rejeição de path inválido).
- `python tools/import-language-data.py --source data/language --output data/language/language-data-with-strokes.sqlite3`: passou; gerou base temporária com 219.330 palavras, 13.108 kanji e 6.703 referências de traços.
- Consultas SQLite nessa base confirmaram 6.703 linhas e contagens esperadas para 日, 月 e 人.
- `npm run check`: passou (92 arquivos TS arquiteturais, arquitetura 9/9, Angular 49/49, formato/lint/rustfmt/Clippy e testes Rust do workspace). Uma falha inicial de arquitetura levou `ClientRectLike` a virar alias local; um uso de `toReversed` incompatível com a target library foi substituído por `reverse`; depois disso a suíte completa passou.
- `npm run build`: passou com chunk Angular `kanji-handwriting-page` e Tauri Release locked. O aviso não bloqueante existente de `emulator.page.scss` segue em 10,72 KiB/8 KiB.
- A base de teste gerada não substituiu o banco instalado do usuário. Nenhum desktop foi aberto; desenho em touch/caneta, DPI, leitura visual, microfone e QA humano ficam para o guia final.

## Limitações e recuperação

A tela exporta SVG/PNG localmente e, somente apos acao explicita, salva tentativas por perfil. Ainda faltam evidencias de escrita no EXP-08, integracao a flashcards e calibracao com amostra revisada por humanos; feedback geometrico nao e avaliacao escolar.

Para provisionar os dados na base local que o desktop lê, executar `scripts/fetch-language-data.ps1` e depois `scripts/import-language-data.ps1` com `-OutputPath` apontando para uma cópia de teste do banco de dados de idioma. A importação substitui atomicamente a base de idioma escolhida; não substituir uma base de usuário sem backup e validação prévia. Rollback de código pode deixar a base mais nova, já que leitores antigos ignoram a tabela opcional.

## Decisão

**PARCIAL.** Desenho, guia, comparacao, export local e persistencia opcional por perfil estao implementados. Integracao ao estudo, calibracao humana e QA de entrada fisica ficam pendentes.


## Export local do desenho — 2026-12-03

A pagina exporta somente os tracos desenhados pelo usuario em SVG autocontido ou PNG transparente; a camada de referencia/guia nao e incluida. O SVG usa coordenadas normalizadas e paths sem conteudo externo, e o validador limita o desenho a 500 tracos/50.000 pontos, rejeitando coordenadas invalidas ou strokes incompletos. Os arquivos sao gerados localmente via Blob/download e nao sao persistidos nem enviados.

- `npm test -- --watch=false`: 79/79 passou (24 arquivos), incluindo validacao de SVG e limites.
- `npm run check` passou: arquitetura 137 TS/9 regras, Angular 79/79, Rust workspace 97 passaram e 3 integracoes live opcionais ignoradas; fmt, Clippy e lint passaram. `npm run build` passou Angular production e Tauri Release locked. Aviso preexistente: `emulator.page.scss` 10,90 KiB/8 KiB.
- Persistencia opcional de tentativas por perfil, exclusao e integracao de evidencia de escrita no EXP-08 seguem pendentes; QA visual/export real fica no guia.


## Persistencia opcional por perfil — 2026-12-03

A tela lista perfis de estudo existentes, permite salvar explicitamente o desenho normalizado associado ao kanji e versao do KanjiVG, e lista as 20 tentativas recentes do kanji no perfil selecionado. O usuario pode apagar uma tentativa com confirmacao; apagar o perfil remove suas tentativas via FK/cascade. As coordenadas, contagem de tracos, status aproximado e data sao validados no storage local. Migracao SQLite v16->v17 cria tabela nova e indice; nao altera dados anteriores. O status de feedback e apenas resultado aproximado/autoavaliacao e nao alimenta EXP-08 Writing porque o modelo atual nao tem uma dimensao de escrita dedicada.

- Testes storage: 35/35; cobrem isolamento, save/delete, cascade do perfil, limites de coordenadas e migration v16->v17. `npm run check` passou com Angular 79/79 e workspace Rust completo. `npm run build` passou: Angular production e Tauri Release locked. Aviso SCSS preexistente: `emulator.page.scss` 10,90 KiB/8 KiB.
- QA manual de criacao/selecao de perfil, save, reabertura, exclusao e export esta no roteiro local.


## Integração com flashcards e EXP-08 — retomada 2026-12-03

- `/kanji-handwriting` agora oferece criação explícita de cartão `kanji` para o perfil selecionado, via API pública de cartões da feature Study. A frente é o caractere consultado; o verso recebe leituras/significados locais como sugestão editável e exige confirmação. Nenhum traço/imagem é anexado automaticamente.
- Salvar uma tentativa de escrita cria, na mesma transação SQLite, um evento EXP-08 de dimensão `writing`, tipo `exposure`, com `correct=NULL`. Isso registra prática sem transformar feedback geométrico em acerto ou nota. A estimativa de escrita mostra estado qualitativo de prática, separada da leitura. Excluir tentativa remove seu evento; excluir perfil continua removendo ambos por cascade.
- Migration v23→v24 amplia a dimensão permitida e reconstrói `learning_events` e a tabela dependente `study_attempts` em transação com preservação dos registros e verificação de foreign keys. O smoke NSIS agora exige schema v24 e a dimensão `writing`.
- `cargo test -p kotobaboy-storage --locked`: 46/46 passou, incluindo migration v23→v24 com evento/tentativa preservados, exposição de escrita, ausência de correção, projeção e exclusão sincronizada.
- O cartão precisa de QA manual de criação, reabertura no `/study` e isolamento por perfil. Canvas com touch/caneta, desenho/reabertura/exclusão, export SVG/PNG e leitor de tela também aguardam validação física. A comparação continua aproximada e não certifica caligrafia; não há amostra revisada por humano.

A fase permanece **PARCIAL** por calibração humana/variantes de escrita e QA visual/físico.

- `npm run check`: passou após a integração (182 arquivos TypeScript, arquitetura 9/9, Angular 164/164, Prettier/ESLint, rustfmt, Clippy e workspace Rust). Três integrações live opcionais foram ignoradas por dependerem de serviços locais.
- `npm run build`: passou, incluindo Angular production e `cargo build -p kotobaboy-desktop --release --locked`. Aviso não bloqueante: SCSS do emulador 11,63 KiB/8 KiB.
- `git diff --check`: passou. O parser PowerShell de `scripts/smoke-nsis-ci.ps1` também passou; o smoke de instalação/NSIS não foi executado.
- CI GitHub remoto não foi executado; o diretório `target/third-party-resources` existe na etapa standalone do workflow para satisfazer o caminho de recurso Tauri. É necessário executar Actions quando houver push autorizado.
