# KB-EXP-21A — Fontes de leitura

**Status: PARCIAL.** Local TXT/PNG/PDF/CBZ reading and bounded EPUB text extraction are available. PNG sets, PDFs and CBZ archives become bounded in-memory pages, with local OCR, region ordering, navigation and profile-scoped reading position. EPUB imports extract chapter text in spine order and retain ruby readings as parenthetical text. A user-reviewed token can now seed a study card and use the existing local Japanese TTS; translation linking, antisspoiler context, advanced selection workflows and desktop QA remain open.

## Evidence

The `/reading-sources` page implements local TXT/pasted text with a 200,000 character bound, normalized newlines, stable content hash, Japanese tokenization and grammar candidates. The tests and full checks are recorded in [KB-EXP-21](KB-EXP-21-content-source-api.md).

## Unsupported formats and capabilities

Visual novel adapters, translation integration and antisspoiler document context remain unavailable. Local system Japanese TTS is available on analyzed tokens when an installed voice exists; it does not require network access. OCR by selected region is supported for PNG and rendered PDF/CBZ pages, and position is persisted by profile/content edition hash. Up to 50 user-selected local PNG pages (64 MiB total, 8 MiB/16 MP per page) are supported in volatile session memory; pages are ordered by natural filename. CBZ ZIP paths are checked and PNG/JPEG entries are read as streams without extracting files. EPUB contributes text only: no HTML or script from the archive is rendered, images and other embedded resources are not fetched, and source files remain volatile.

Manual QA is pending for actual TXT/PDF imports in the desktop WebView, Unicode/large files and focus/keyboard accessibility. Future document support requires authorized fixtures and explicit provenance/rights metadata.

## Complemento: PDF local — 2026-12-03

O leitor usa `pdfjs-dist` 6.5.438 (Apache-2.0), com versão fixada no `package-lock.json`. O PDF é lido do arquivo escolhido pelo usuário, limitado a 64 MiB e 50 páginas, e rasterizado sequencialmente em páginas PNG voláteis. Cada página fica limitada a 16 megapixels/8192 pixels por lado e 8 MiB codificados; o conjunto renderizado é limitado a 64 MiB. PDF.js recebe os bytes locais, desativa annotations/XFA e usa worker e dados de fontes/CMaps/WASM empacotados localmente. Não há URL remota, execução de scripts do documento ou persistência do arquivo original.

A página PDF reutiliza navegação, zoom, direção, posição por perfil/hash, seleção/reordenação de regiões e OCR local. A identidade da edição deriva dos hashes PNG renderizados; salvar uma captura continua registrando somente texto reconhecido e metadados. PDFs com senha são recusados e arquivos inválidos/fora dos limites exibem erro recuperável. O cancelamento da rota/tela cancela tarefa de renderização e libera o worker e URLs temporárias.

Validação automática deste complemento: `npm test -- --watch=false` passou com 26 arquivos/93 testes; `npm run check` passou (141 arquivos TypeScript, arquitetura 9/9, lint, Angular 93/93 e Rust Clippy/testes); `npm run build` passou Angular production e Tauri Release locked e publicou `pdf.worker.min.mjs`, CMaps, fontes padrão e WASM na saída local. CSP Tauri permite worker do PDF e acesso a recursos da mesma origem; `blob:` é permitido somente como origem de worker para o inflater fflate criado a partir do bundle local. Não foram adicionados hosts externos. `npm run package` passou e gerou preview NSIS x64 de 29,39 MiB, SHA-256 `13C1BAC1B5CB0922B8A60195111BB5A48AD24988F43CA65EC3478B91D1321DA3`, Authenticode `NotSigned`; não instalado nem publicado. O inventário tem 1.139 registros, incluindo `pdfjs-dist` Apache-2.0. O aviso anterior do orçamento SCSS do emulador (10,90 KiB/8 KiB) continua. Os testes automatizados verificam limites e cancelamento; não comprovam renderização/OCR de PDF real na WebView. QA manual de PDF, PDFs japoneses, falha de senha e instalação do pacote permanece no guia.

## Complemento: CBZ local — 2026-12-03

Arquivos `.cbz` são limitados a 64 MiB, até 500 entradas e até 50 páginas PNG/JPEG. Entradas relativas são normalizadas e nomes absolutos, `..`, segmentos vazios e caminhos com letra de unidade são rejeitados; o leitor nunca grava nem extrai entradas no disco. Cada página descompactada tem limite de 8 MiB e o conjunto renderizado não supera 64 MiB. PNG mantém os bytes originais em memória; JPEG tem dimensões lidas do cabeçalho antes de decodificar, fica limitado a 16 MP/8192 px e é convertido localmente para PNG. GIF, BMP e WebP não são aceitos. DEFLATE usa worker limitado por página, processado sequencialmente; o cancelamento termina o worker atual e encerra o restante do fluxo.

Testes geram um ZIP local real com páginas PNG e verificam ordenação natural, rejeição de traversal, limite de expansão e cancelamento; o parser de dimensões JPEG é exercitado com cabeçalho de fixture. Esses testes não comprovam conversão de JPEG em WebView nem worker DEFLATE real, que ficam no QA manual. Ao abrir CBZ, posição por perfil/hash, direção, zoom, regiões e OCR são reutilizados; apenas texto salvo explicitamente entra no histórico.

Validação automática CBZ (2026-12-03): `npm test -- --watch=false` passou com 27 arquivos/99 testes; `npm run check` passou com arquitetura, formatação, lint, Rust fmt/Clippy/workspace tests e Angular 99/99. `npm run package` passou com Tauri Release locked; instalador NSIS x64 de 29,47 MiB, SHA-256 `A776F2899A3B5857F57B95B1998A00C589C12BB3696D6870ED8F17F72F53F773`, Authenticode `NotSigned`, não instalado nem publicado. Inventário: 1.140 dependências, incluindo `fflate` 0.8.3 MIT. CSP `worker-src` permite o bundle local e blob workers usados apenas pelo inflater; `connect-src` permite os recursos do app local. Sem acesso a hosts externos. Permanecem QA manual com CBZ de PNG/JPEG real, WebView/Tauri worker/CSP, OCR de mangá e install smoke; ver guia.

## Complemento PNG multipagina ? 2026-12-03

The reader accepts multiple user-provided PNG pages, orders them naturally by filename, previews one page at a time, supports RTL/LTR navigation by button or arrow keys, bounded zoom (50-250%) and fit-to-width, and reuses local OCR for the selected page. Files stay in memory with count/aggregate-byte limits; object URLs are revoked when pages are replaced or the view closes. PDF/EPUB/CBZ remain unsupported; local region OCR and profile-scoped position are available.

The EXP-21 follow-up adds explicit per-profile text snapshots to a local history. A saved image source retains only the OCR text and metadata/hash, never the PNG bytes or original path. Saving, reopening and deleting history are manual actions. See [KB-EXP-21](KB-EXP-21-content-source-api.md) for schema 18 and validation evidence; reader position uses schema 19.

## Complemento: OCR por região — 2026-12-03

As páginas PNG aceitam até 32 regiões por página, selecionadas por arraste ou teclado, com edição e ordem de leitura manual. O OCR combinado processa os recortes sequencialmente e retorna o texto na ordem definida; cada recorte preserva os limites de 16 megapixels/8 MiB e buffers temporários são liberados. O PNG original nunca é enviado na chamada OCR por região. Os testes cobrem geometria, bounds, manipulação de regiões, reordenação e ordem dos recortes encaminhados. OCR com worker real e QA visual permanecem pendentes.

- `npm run check`: passou com arquitetura 139 arquivos TS, testes de arquitetura 9/9, Angular 85/85, Rust workspace 103 ativos/3 integracoes live opcionais ignoradas, format, lint, rustfmt e Clippy.
- `npm run build`: Angular production e Tauri Release locked passaram. Aviso preexistente do emulador: SCSS 10,90 KiB/8 KiB.

## Complemento: posição persistida — 2026-12-03

O leitor agora identifica um conjunto de páginas pela sequência de hashes do conteúdo, sem guardar caminho de arquivo nem bytes PNG. A posição (página, direção e zoom de 50–250%) é persistida com debounce de 250 ms e chaveada por perfil/hash da edição; ao reimportar o mesmo conjunto, restaura estado e executa OCR local da página restaurada. Perfil ou edição diferentes não compartilham posição. A migração v18→v19 cria `reading_positions`; backups schema 19 exigem a tabela e backups antigos continuam migráveis em staging.

Antes deste complemento, página/direção/zoom existiam apenas em sinais da tela e reiniciavam ao reimportar. A implementação fica em `ReadingSourcesPage`/`ReadingSourceService`, no utilitário `readingEditionHash`, nos comandos `get_reading_position`/`save_reading_position` e na camada `crates/storage` (migração e consultas). Para rollback de código, reverta apenas o commit deste complemento; não faça downgrade manual do banco v19. Antes de voltar a um binário antigo, faça backup com a versão atual: ela pode rejeitar um schema mais novo ao iniciar.

Os testes de armazenamento cobrem migração, upsert, limites e isolamento entre perfis; testes Angular cobrem hash estável da edição, contratos Tauri e restauração de página/direção/zoom. QA manual de persistência e recuperação por backup continua pendente.

Validação deste complemento: `cargo test -p kotobaboy-storage --locked` passou 41/41; os testes focados do reader passaram 13/13; `npm run check` passou (arquitetura 139 arquivos/9 regras, Angular 87/87, Rust 105 ativos e 3 integrações live opcionais ignoradas); `npm run build` passou Angular production e Tauri Release locked. OCR worker Python passou 4/4 e o benchmark Unicode 1/1. O parser PowerShell e o verificador extraído do smoke NSIS passaram contra banco sintético schema 19 com as quatro tabelas/colunas requeridas. O smoke de instalação NSIS no runner GitHub e QA desktop seguem pendentes. Aviso de build já existente: `emulator.page.scss` 10,90 KiB para orçamento de 8 KiB.

## Complemento: ordem de leitura multi-região — 2026-12-03

Cada página admite até 32 regiões, numeradas pela ordem atual e marcadas por arraste ou Enter. A pessoa pode selecionar, mover para cima/baixo e remover cada região. “Reconhecer todas na ordem” recorta cada uma e chama o worker sequencialmente; o texto combina os resultados nessa ordem, limitado a 200.000 caracteres. Escape/limpar remove as regiões da página. Teste Angular verifica que o OCR recebe os recortes na ordem reordenada e monta o texto na mesma sequência.

Validação incremental: os testes focados de leitura passaram 14/14; `npm run check` passou com Angular 88/88, arquitetura 139 arquivos/9 regras e Rust workspace 105 ativos/3 live opcionais ignorados; `npm run build` passou Angular production e Tauri Release locked. `npm run package` gerou prévia NSIS schema 19 de 27,13 MiB, SHA-256 `A5972FE146261EFA94C8D6EC277AB986425197B9551805764586DB75D6F019C6`, Authenticode `NotSigned`. Não instalada nem publicada. OCR worker real, fluxo visual/acessibilidade e instalação em runner permanecem para QA.

## Complemento: EPUB local — 2026-12-03

`/reading-sources` agora importa EPUB local como texto extraído, mantendo a ordem dos capítulos declarada no spine, separação entre capítulos e ruby como `base（leitura）`. Elementos de script, estilo, mídia e conteúdo incorporado não são executados, renderizados nem buscados; somente os XHTML listados no spine são lidos. Referências externas, caminhos absolutos/escapados, entradas duplicadas, XML com DTD/ENTITY e metadados/spine inválidos são recusados. A origem e o hash são calculados sobre o texto normalizado; o EPUB original não é persistido. O histórico continua opcional e salva apenas snapshot textual e metadados após ação explícita.

Limites: arquivo ZIP até 64 MiB/2.000 entradas; arquivos de controle até 1 MiB; capítulo até 2 MiB; no máximo 50 capítulos e 32 MiB descompactados no spine; texto extraído limitado a 200.000 caracteres. EPUBs protegidos por DRM, conteúdo remoto, imagem/paginação visual, áudio/vídeo incorporado e CSS não são suportados.

Testes acrescentados cobrem extração real de ZIP guardado e DEFLATE, ordem e exclusão de item `linear="no"`, ruby, scripts/estilos ignorados, metadados ausentes, alvo de spine inexistente, referências externas/absolutas, caminho escapado, nomes de entrada duplicados, capítulo/spine acima do limite e cancelamento durante a leitura. O helper compartilhado também tem teste de cancelamento durante leitura de saída pelo inflater DEFLATE; CBZ ganhou regressão com página comprimida. Isso exercita o fluxo de worker no ambiente automatizado, mas não comprova o worker/CSP na WebView Tauri.

Validação observada em 2026-12-03: `npm run check` passou (147 arquivos TypeScript de arquitetura, 9/9 testes de arquitetura, lint/formatação, Angular 111/111 e workspace Rust 89 ativos/3 integrações opcionais ignoradas); `npm run build` passou com Angular production e Rust Release locked; `powershell -NoProfile -File scripts/build-mgba.ps1 -Configuration Release` passou com CTest 1/1. `npm run package` passou e produziu preview NSIS x64 de 29,43 MiB, SHA-256 `72B10F667480753682404F2F11001DBB83527AF6382E327697C37C425B2C5259`, Authenticode `NotSigned`; não instalado nem publicado. O pacote inclui inventário de 1.140 dependências, 21 textos SPDX e fonte mGBA pinada. O primeiro `cargo test` havia falhado ao ligar contra shim nativo antigo sem `kb_mgba_core_replace_cheats`; a reconstrução pelo script versionado acima corrigiu o artefato, e a repetição de `npm run check` passou. QA de EPUB/CBZ real em WebView, CSP/worker, navegação/acessibilidade, conteúdo japonês, OCR, cancelamento visual e smoke de instalação continuam pendentes no roteiro.

Entrega Git: commit local `df9d7e6 feat(reader): validate local EPUB text imports`. `git push origin main` foi tentado conforme autorização registrada no prompt, mas o remoto respondeu HTTP 403 (`Permission ... denied`); `main` está um commit à frente de `origin/main`. O commit permanece local até que as credenciais tenham permissão de escrita.

## Complemento: cartões a partir do leitor — 2026-12-03

Depois da análise local, cada token pode abrir um rascunho de cartão no perfil selecionado. A frente começa com o token e permanece editável; o usuário escreve o verso, sem tradução inventada. O contexto da sentença é limitado a 2.000 caracteres e fica apenas em memória até a pessoa marcar explicitamente **Incluir a frase de origem selecionada no cartão**; sem essa opção, `sourceText` é nulo. Cartões originados de documentos locais não recebem hash de ROM nem ID de diálogo. O fluxo usa a superfície pública `features/study/public-api.ts`, sem importar detalhes privados do estudo.

Cobertura automatizada verifica contexto e faixa UTF-16 inválida/limite de comprimento e confirma que o comando `save_study_card` recebe perfil, frente, verso e origem opcional esperados. Não prova visual nem persistência em WebView real.

- Testes focados de leitura: 7 arquivos, 39/39 passaram.
- `npm run check`: passou; arquitetura 155 arquivos TypeScript, 9/9 regras, Angular 120/120, formato, lint, rustfmt, Clippy e testes workspace Rust. Três integrações live opcionais de OCR/Ollama foram ignoradas por dependerem de ambiente/serviços locais.
- `npm run build`: passou Angular production e Tauri Release locked; aviso existente `emulator.page.scss` 10,90 KiB/8 KiB.
- `npm run package`: passou; prévia NSIS x64 local de 29,39 MiB (30.822.652 bytes), SHA-256 `0E05125DE78FEB93F1A7737A0A299DC5865CD8028151683EBF9837466F1F7760`, Authenticode `NotSigned`. Não instalada nem publicada.
- QA manual continua necessário para criar/revisar um cartão a partir de TXT/EPUB/OCR na aplicação instalada e confirmar leitor de tela/foco e opt-in da frase.

## Complemento: TTS japonês no leitor — 2026-12-03

Tokens analisados podem ser reproduzidos individualmente pela `JapaneseTtsService` compartilhada. A interface lista apenas vozes japonesas locais já disponíveis no sistema, usa o volume de TTS existente e permite interromper a reprodução. Sem voz instalada, o leitor informa indisponibilidade. A página cancela voz ativa ao sair; nenhum texto é enviado à rede. A integração reutiliza o contrato público do emulador e não introduz outro provider.

O teste do leitor confirma a requisição local por token com voz selecionada e volume configurado; a suíte existente do serviço TTS cobre voz local, cancelamento de callback atrasado e repetição limitada. Isso não prova audibilidade na máquina atual.

Validação final do incremento de cartão/TTS:

- `npm run check`: passou; arquitetura 155 arquivos TS, regras 9/9, Angular 120/120, lint/formato, rustfmt, Clippy e workspace Rust; 3 integrações live opcionais ignoradas por ausência de serviço/modelo local.
- `npm run build`: passou Angular production/Tauri Release locked; aviso já conhecido `emulator.page.scss` 10,90 KiB/8 KiB.
- Teste focado da página após TTS: 6/6 passou; suíte focada completa do leitor no checkpoint de cartões: 39/39 passou.
- `npm run package`: passou; prévia NSIS x64 local de 29.40 MiB (30,830,417 bytes), SHA-256 `1739300820C2EAFCC68BBE60F9F13B5FB990DEDD7C5449023BDD67085E8DFDDC`, Authenticode `NotSigned`, não instalada nem publicada.
- QA manual de áudio local, criação/revisão de cartão, acessibilidade e WebView instalada fica no roteiro do usuário.


## Complemento: tradução local explícita — 2026-12-03

O leitor pode consultar modelos Ollama locais somente após a pessoa marcar o consentimento específico. A ação de tradução usa a frase que contém o token analisado, e envia `includeContext`, `includeGlossary` e `includeStoryContext` como `false`; o resultado não é salvo no histórico. Trocar a fonte, desmarcar o consentimento ou cancelar invalida a requisição e pede cancelamento ao provider. A UI ignora resultados atrasados que não correspondem à fonte/token ativos.

Também corrigi o comando Tauri de tradução para executar descoberta de modelos, leitura de contexto, SQLite e inferência Ollama em `spawn_blocking`. O estado de cancelamento compartilhado entre comandos assíncronos permanece protegido por lock curto; nenhuma trava fica mantida durante inferência ou I/O.

- Testes focados do leitor passaram 39/39; novos testes Rust de identificador limitado, cancelamento compartilhado e limite da fila passaram 3/3.
- `npm run check`: passou; arquitetura 155 arquivos TypeScript, 9/9 regras, Angular 120/120, lint/formato, rustfmt, Clippy e workspace Rust. Três integrações live opcionais de OCR/Ollama foram ignoradas por dependerem de serviços/modelos locais.
- `npm run build`: passou Angular production e Tauri Release locked. Aviso conhecido: SCSS do emulador 10,90 KiB para orçamento de 8 KiB.
- `npm run package`: passou; preview NSIS x64 29,49 MiB (30.925.205 bytes), SHA-256 `4C4D56C5C86605EC234DF1BE5F8ED6F9DD9DEAAAF583EE706B0C3722FBC41538`, Authenticode `NotSigned`; não instalado nem publicado.
- O teste de UI valida opt-in, flags sem contexto de jogo e apresentação do retorno via serviço controlado; não comprova Ollama real, latência em uso, acessibilidade nem persistência em WebView instalada. QA manual continua pendente.

## Revalidação na retomada — 2026-12-03

`npm run check` passou após schema v24 (182 TypeScript, arquitetura 9/9, Angular 164/164 e workspace Rust) e `npm run build` passou (Angular production e Tauri Release locked). Isso revalida integração/compilação, mas não a WebView/CSP, renderizadores reais PDF/CBZ/EPUB, OCR, workers em produção, áudio, instalação ou acessibilidade física.

O escopo continua local e limitado: arquivos do usuário são voláteis; import EPUB é textual, sem renderizar/baixar recursos; PDF/CBZ têm limites de tamanho/quantidade; cartão exige ação explícita e frase-fonte é opt-in. EXP-21A permanece **PARCIAL** até QA manual desktop/mobile e instalação.
