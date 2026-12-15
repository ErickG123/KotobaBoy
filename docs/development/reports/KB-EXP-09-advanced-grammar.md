# KB-EXP-09 — Gramática avançada e caderno

**Status:** PARCIAL
**Data:** 2026-12-03

## Inventário e implementação

- O crate `kotobaboy-japanese-nlp` já usava Lindera/IPADIC, devolvendo superfície, lema, leitura, classe, flexão e faixas UTF-8/UTF-16. As dicas de partículas foram preservadas e passaram a compartilhar a versão `kotobaboy-grammar-0.2.0`.
- `crates/japanese-nlp/src/grammar.rs` acrescenta um catálogo local versionado com explicações em pt-BR, condições, registro, exemplos curtos próprios, referências e nível JLPT indisponível. O analisador procura construções somente em limites de tokens; destaca spans originais e marca leituras como candidatas dependentes de contexto.
- A fase atual cobre candidatos para `〜ておく/〜とく`, `〜てしまう/〜ちゃう`, obrigação coloquial, `〜たい`, `〜たほうがいい` e a forma ambígua `〜れる/〜られる`. O comando Tauri `analyze_japanese_grammar` entrega tokens, candidatos, catálogo e spans ao Grammar Lab.
- A rota Gramática contém campo de análise, spans destacados sem alterar a frase, decomposição morfológica, exemplos e links de referência. O caderno usa o armazenamento local do perfil WebView e permite busca, edição da expansão/leitura/exemplo/anotação, favorito, exclusão confirmada e export JSON. O original do texto continua intacto.
- As referências consultadas para orientar descrições incluem [Tae Kim — ておく](https://guidetojapanese.org/grammar_guide.pdf#page=120), [Tae Kim — しまう e contrações](https://guidetojapanese.org/learn/category/complete-guide/potential-and-uncertainty/), [Tae Kim — obrigação](https://guidetojapanese.org/learn/grammar/must) e [Tae Kim — desejo](https://guidetojapanese.org/learn/grammar/desire). Exemplos do catálogo foram escritos para o projeto; níveis JLPT não são inferidos.

## Requisito → evidência

| Requisito | Implementação | Evidência |
|---|---|---|
| Morfologia e offsets interoperáveis | Tokens Lindera com byte range e UTF-16; spans derivados de fronteiras de token | Testes Rust do crate cobrem tokenização, contração, Unicode suplementar e texto sem regra |
| Catálogo localizado e cauteloso | Regras locais versionadas, exemplos próprios, registro, fonte, condições e alternativas | Teste valida versão/fontes e ausência de nível JLPT não fundamentado |
| Grammar Lab e decomposição | Comando Tauri e página Angular lazy-loaded | `npm run check`, build Angular/Tauri |
| Caderno | CRUD e export JSON local por WebView | Fluxo implementado; QA de persistência visual ainda não realizado pelo usuário |
| Corpus e métricas | Não há corpus independente rotulado/revisado nesta fase | Precision/recall não publicados; seria enganoso calculá-los com fixtures de desenvolvimento |

## Validação executada

- `cargo test -p kotobaboy-japanese-nlp --locked`: 8/8 testes passaram.
- `cargo check -p kotobaboy-desktop --locked`: passou após integração do comando.
- `npm run check`: passou em 2026-12-03; arquitetura em 75 arquivos TypeScript e 9/9 regras, Prettier, lint, 41/41 testes Angular, rustfmt, Clippy com `-D warnings` e 74 testes Rust. Três integrações opcionais foram ignoradas porque exigem Manga OCR/Python local ou Ollama e modelo local.
- `npm run build`: passou com bundle Angular production e Tauri Release locked. O aviso preexistente de orçamento `emulator.page.scss` continua em 9,64 KiB para limite de 8 KiB.
- QA manual do desktop, navegação, persistência no WebView, leitura de referências e captura OCR fica para a rodada do usuário. Áudio de computador pode permanecer mutado nesses testes funcionais; só a confirmação de audibilidade exige saída audível.

## Limitações e pendências

- Ainda faltam `〜てんの`, flexões mais amplas, formas polidas/informais completas, volitiva, condicionais, causativa, honoríficos, dialetos e linguagem arcaica. A passiva/potencial/honorífica está deliberadamente agrupada como ambígua; não é classificador definitivo.
- Não há contrato estruturado `PatternComparison` para comparar `たい/よう/つもり/べき/ほうがいい`; a comparação precisa de curadoria e exemplos próprios antes de alegar cobertura.
- Não há revisão independente do corpus, precision/recall, perfis de falante no EXP-06, ligação a diálogo/perfil, importação de caderno, ou análise por amostra de OCR real.
- A persistência do caderno é por perfil local do WebView, não por usuário/estudante do mapa de conhecimento; reinstalar/limpar dados do WebView pode remover notas. O export JSON é a cópia recuperável disponível.
- Nenhuma migração SQLite foi necessária nesta fase. Rollback consiste em reverter o código de Grammar Lab; notas já exportadas continuam arquivos do usuário e não são alteradas.

## Decisão

**PARCIAL.** O fluxo local e versionado funciona e passou nas validações automatizadas. Não declarar a fase concluída enquanto as formas linguísticas listadas, comparação estruturada, vínculo de perfil, corpus revisado e QA manual permanecerem sem evidência.


## Follow-up de cobertura e comparação — 2026-12-03

- Regras locais evoluíram para kotobaboy-grammar-0.3.0, acrescentando candidatos morfológicos para condicionais ば/たら/なら/と, volitiva, causativa, contração de ている, intenção つもり e dever/expectativa べき. Condicionais ば/たら também verificam forma e classe morfológica; os spans preservam o original e os offsets UTF-8/UTF-16. Todos os resultados continuam candidatos dependentes de contexto.
- O Grammar Lab recebe três comparações curadas: たい/volitiva/つもり, conselho ほうがいい/べき e quatro condicionais (ば/たら/なら/と). As explicações aparecem no painel local; níveis JLPT seguem indisponíveis sem fonte confiável.
- Testes de regressão usam exemplos próprios e verificam candidatos, contexto, formas verbais e adjetivais, offsets suplementares e referências válidas nas comparações. Não constituem corpus independente; precision/recall continuam não publicados.
- cargo test -p kotobaboy-japanese-nlp --locked: 12/12 passou. cargo clippy -p kotobaboy-japanese-nlp --all-targets --locked -- -D warnings: passou. cargo check -p kotobaboy-desktop --locked: passou. npm run check: arquitetura 128 arquivos/9 testes, Angular 60/60 e workspace Rust 89 passaram; três integrações opcionais foram ignoradas por dependências locais.
- npm run build: passou, incluindo bundle Angular e Tauri Release locked. Aviso existente: emulator.page.scss 10,72 KiB versus budget de 8 KiB. QA visual e revisão linguística independente ficam para o usuário.

Status segue PARCIAL. Ainda faltam cobertura de flexões/dialetos/arcaico mais ampla, comparações adicionais, corpus rotulado revisado e validação humana dos candidatos e do Grammar Lab. Reverter grammar.rs, o contrato do comando e a seção de comparação do template restaura a versão anterior; não há migração de dados.

## Follow-up — link para perfis de fala EXP-06 (2026-12-03)

- O Grammar Lab oferece link para os perfis de fala em **Contexto da aventura** e encaminha o SHA da ROM ativa como filtro. A rota de destino respeita esse parâmetro se ainda corresponder a um jogo local; sem hash válido, mantém o fallback do jogo ativo.
- A integração é navegacional: não associa automaticamente o texto analisado a uma pessoa nem infere gênero, falante ou estilo. A atribuição continua manual na tela EXP-06.
- `npm run check` passou (178 TypeScript, arquitetura 9/9, Angular 160/160, Rust workspace; três integrações live opcionais ignoradas). `npm run build` passou com Angular production e Tauri Release locked. Aviso existente do SCSS do emulador: 11,16 KiB/8 KiB.
- A fase continua PARCIAL por lacunas de formas linguísticas, comparação/curadoria, corpus independente rotulado e revisão humana; QA visual fica para a rodada final. Nenhuma migração foi necessária.

## Follow-up — importação JSON do caderno (2026-12-15)

- Adicionada importação JSON validada ao Caderno de Gramática (`grammar-notebook.util.ts`, `GrammarService.importFromJson` e seletor de arquivo em `grammar-lab.page.html`).
- A importação exige `schemaVersion === 1`, limite máximo de 2 MiB, validação estrutural/limites por campo de `GrammarNote`, deduplicação por `id` e teto global de 2.000 anotações.
- Evidências: `grammar-notebook.util.spec.ts` (2/2), `npm run check:architecture`, `npm run test:architecture` (9/9), `npm run lint`, `npm test` (65 arquivos, 236 testes) e `ng build` passaram.
- Permanece PARCIAL: cobertura linguística mais ampla (dialetos/arcaico/honoríficos), corpus independente rotulado, revisão linguística humana e QA visual/manual.

## Follow-up — regras `kotobaboy-grammar-0.4.0` (2026-12-15)

- `crates/japanese-nlp/src/grammar.rs` evoluído para `kotobaboy-grammar-0.4.0`, acrescentando candidatos para `〜てみる / 〜でみる` (`te-miru`), `〜てある` (`te-aru`) e registro formal/cortês `〜ございます / 〜ております` (`honorific-gozaimasu`), além da comparação curada `te-aspects` (`おく / しまう / みる / ある`).
- Evidências: `cargo test -p kotobaboy-japanese-nlp --locked` (`13/13`) e `cargo clippy -p kotobaboy-japanese-nlp --all-targets --locked -- -D warnings` passaram.
- Permanece PARCIAL: dialetos regionais completos, linguagem arcaica, corpus rotulado independente, revisão humana e QA visual/manual.
