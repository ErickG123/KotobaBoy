# KB-EXP-14 — Dificuldade linguística e recomendações de jogos

**Status: PARCIAL** — recursos locais implementados e validados por testes automatizados; perfil linguístico completo, persistência reprodutível e QA manual permanecem pendentes.

## Inventário e decisões

- O app já tinha histórico local de diálogos corrigíveis, tokens Lindera/IPADIC, perfis pessoais de conhecimento e biblioteca identificada por SHA-256. Não havia análise de corpus por jogo nem recomendações.
- A análise usa somente diálogos capturados para o hash escolhido. Seleciona no máximo 100 itens recentes, e no máximo 20.000 caracteres, sem transportar ROM, imagem ou textos do corpus pela UI além dos tokens agregados retornados.
- Para cada diálogo, o texto corrigido é preferido ao OCR original. A captura é limitada no SQL a 20.001 caracteres para conter o consumo de memória mesmo que uma linha local seja inesperadamente grande. Os contadores distinguem diálogos efetivamente corrigidos dos que preservam o texto OCR.
- Inferência morfológica roda em `spawn_blocking` após a leitura do SQLite terminar; o lock não acompanha a análise. Não há cache persistido: corrigir ou excluir diálogos exige atualizar a análise na tela, e o perfil selecionado recalcula a cobertura em memória.
- IPADIC não fornece nível JLPT confiável nem senseKey desambiguado para esta integração. O app mostra nível desconhecido e evita somar sentidos homógrafos distintos; gêneros de fala e estatísticas do jogo inteiro também são indisponíveis.

## Requisitos e evidências

| Requisito | Implementação | Evidência |
|---|---|---|
| Escopo real, período e proveniência | Comando `analyze_game_corpus`, amostra recente limitada, contagem total/amostrada, correções, período e versões do dicionário/regras | `game_corpus_sample_is_bounded_and_uses_latest_corrected_dialogs`; `npm run check` |
| Análise fora do runtime/emulador | Análise assíncrona em `spawn_blocking`, após liberação da consulta SQLite | `cargo clippy --workspace --all-targets --locked -- -D warnings`; `cargo test --workspace --locked` |
| Perfil observável | UI `/recommendations` mostra tokens, superfícies, pares lema-leitura, kanji/kana, pistas gramaticais, desconhecido JLPT, tamanho/limite e período da amostra | bundle de produção em `npm run build`; QA visual final ainda pendente |
| Cobertura individual cautelosa | Correspondência por lema+leitura e dimensão de significado; estados recognized/consolidated; ambiguidade entre sentidos é retirada do denominador; denominador zero fica indisponível | `game-recommendation.util.spec.ts` (homógrafos/leitura, sentidos ambíguos, zero denominator) |
| Recomendação local | Objetivos vocabulário, verbos/lemas, gramática e leitura; faixas familiar/equilibrada/desafiadora; razões mostradas; não analisa ou pontua jogos sem corpus | `game-recommendation.util.spec.ts` (ranking estável); UI Angular compilada |
| Correção OCR | Texto corrigido é usado, mantendo bruto na proveniência; atualização é explicitamente acionada na UI | teste storage verifica bruto/corrigido e amostra limitada |
| Regressões e arquitetura | Novo modelo semântico, adapter local e rota lazy; nenhum import privado da feature de conhecimento | `npm run check` passou: arquitetura 101 arquivos, testes arquiteturais 9/9, Angular 52/52, lint/formato, Rust fmt/Clippy e testes |

## Validação executada

- `npm run check` — PASS. Doctor sem requisito obrigatório ausente; arquitetura 101 arquivos; arquitetura 9/9; formatação e lint; Angular 52/52; Rust fmt e Clippy; workspace Rust 79 passaram, 3 integrações live opcionais ignoradas.
- `npm run build` — PASS. Bundle Angular production e `cargo build -p kotobaboy-desktop --release --locked` passaram. Aviso já existente: `emulator.page.scss` 10,72 KiB contra orçamento de 8 KiB.
- Teste Rust específico `game_corpus_sample_is_bounded_and_uses_latest_corrected_dialogs` está incluído no workspace.
- `grammar.rs` usa `found.span.start_utf16`/`end_utf16`; teste `offsets_remain_interoperable_after_supplementary_unicode` passa e cobre o diagnóstico de campo de `GrammarMatch` apontado no editor.
- Uma primeira execução do workspace encontrou colisão rara entre diretórios temporários de testes WebM concorrentes. O helper usa agora um contador atômico junto ao timestamp/processo; a execução completa posterior passou.

## Limitações e próxima validação

- O número de pares lema-leitura não equivale a sentidos do dicionário. SenseKey e frequência exata por sentido não são fornecidos pelo tokenizador atual; nenhum sense count é inventado.
- JLPT, gênero de fala, lista de nomes próprios/blacklist, intervalos de confiança e estatística de todo o jogo permanecem indisponíveis. A análise é apenas uma amostra dos diálogos capturados e contém possível viés de OCR/captura.
- O ranking é uma ordenação heurística local, opcional e explicável, não uma medida validada de dificuldade pedagógica. A cobertura mede evidência registrada de reconhecimento/consolidação; não comprova compreensão.
- O snapshot reprodutível agora pode ser exportado em JSON versionado por ação explícita; o app não mantém arquivo interno, histórico ou importação desses snapshots. Não há import de agregados licenciados nem recompute automático por evento.
- Usuário fará QA manual no fim: biblioteca real local, perfil vazio versus perfil existente, revisão OCR, atualização após correção/exclusão, objetvos/faixas, filtros de jogos sem dados, teclado/foco e comportamento da janela durante análise. Sem ROMs comerciais de teste, CI remoto ou verificação em outro hardware.

## Revalidação na retomada — 2026-12-03

O estado local foi revalidado após EXP-12A (schema v24) e EXP-13: `npm run check` passou (182 arquivos TypeScript, arquitetura 9/9, Angular 164/164, lint/formatação e workspace Rust); `npm run build` passou com Angular production e Tauri Release locked. A suíte cobre análise limitada/corrigida, denominador zero, ambiguidade de homógrafos e ordenação de recomendações. Não houve mudanças funcionais nesta auditoria porque os limites remanescentes dependem de dados sense/JLPT licenciados, identidade de perfil/snapshot para reprodutibilidade ou avaliação humana, ausentes no repositório.

EXP-14 permanece **PARCIAL**. Não confundir frequência por lema/leitura com sentido lexical, pontuação heurística com dificuldade validada ou corpus de capturas com o jogo completo. QA manual continua adiado para a rodada final.

## Rollback e segurança

Não houve migração SQLite nem dependência externa nesta fase. Remover a rota `/recommendations`, o comando registrado e os módulos `features/recommendations` reverte a funcionalidade. O sampler é somente leitura; dados de ROM permanecem locais e não são abertos pelo comando.

## Follow-up — snapshot reprodutível exportado

Cada análise agora oferece exportação JSON com schema e versões do algoritmo de corpus/recomendação, corpus tokenizado limitado, métricas, objetivo/faixa e resultado calculado. Quando há perfil selecionado, o arquivo inclui somente evidências lexicais de significado que correspondem aos lema-leitura da amostra; não inclui outras evidências do perfil. A exportação exige confirmação porque tokens e hash podem identificar trechos/jogo. ROM, imagem, caminho de arquivo e texto bruto dos diálogos ficam fora do snapshot. A ordenação de evidências usa comparação Unicode independente do locale.

Testes unitários cobrem versão, escopo das evidências, métricas e ausência de evidência quando nenhum perfil é selecionado. `npm run check` passou: arquitetura 188 TypeScript/9 regras, Angular 174/174, lint/formato, rustfmt, Clippy e workspace Rust; três integrações live opcionais foram ignoradas. `npm run build` passou com Angular production e Tauri Release locked. Permanece o aviso SCSS do emulador (11,63 KiB/8 KiB). Exportação manual/abertura do JSON na aplicação instalada ainda requer QA. Este incremento não implementa retenção interna, import/replay de snapshots, dados JLPT/senseKey licenciados, métricas do jogo inteiro ou avaliação pedagógica; EXP-14 continua **PARCIAL**.

## Follow-up — consulta de snapshot importado — 2026-12-06

A página `/recommendations` agora aceita snapshot JSON versionado exportado anteriormente. O parser valida limite de 5 MiB, versão/schema, SHA-256, corpus/tokens, métricas, recomendações e evidências do perfil antes de apresentar uma prévia local. A tela informa que dados de conhecimento vieram do próprio arquivo; snapshots importados não são aplicados ao perfil selecionado, ranking atual ou persistência. Entrada acima do limite é recusada antes de ler o conteúdo.

`game-recommendation-snapshot.util.spec.ts` cobre round-trip válido, JSON/schema inválido, inconsistência entre SHA do corpus/recomendação e limite de tamanho (4/4). Junto aos testes existentes de métricas/snapshot, a suíte focada passou 9/9. `npm run check` passou com arquitetura 233 TypeScript, arquitetura 9/9, Angular 229/229, lint/Prettier, rustfmt, Clippy e 141 testes Rust ativos; três integrações live opcionais (OCR/Ollama) foram ignoradas. `npm run build` passou Angular production e Tauri Release locked; aviso SCSS existente do emulador: 11,98 KiB/8 KiB. Actions `47694056053` confirmou schema v29 no SHA `0e6469b9923f376e65293174db2d3531ca483790`, incluindo pacote NSIS e smoke de instalação/startup isolados. QA manual do seletor/download no WebView instalado permanece pendente.

Esta implementação atende consulta/importação somente leitura; não cria retenção interna, replay de corpus ou recomputação a partir de um snapshot importado. O snapshot pode conter tokens, hash de jogo e projeção lexical privada e deve permanecer sob controle local do usuário. EXP-14 continua **PARCIAL**.
