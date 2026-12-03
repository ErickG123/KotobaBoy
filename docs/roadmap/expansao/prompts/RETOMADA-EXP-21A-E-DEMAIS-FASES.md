# Retomada — EXP-21A e fases restantes

Este documento registra o estado interrompido em 2026-12-03 e o andamento da retomada iniciada nesta sessão.

## Estado publicado

Na branch `main`, o último commit publicado antes desta interrupção é `321dff8 feat(reader): support bounded local CBZ archives`. PDF local está no commit anterior `85321d2 feat(reader): add bounded local PDF reading`. Ambos já foram enviados ao remoto.

## Estado local no início da retomada

Há alterações locais para concluir a importação de EPUB como texto. Elas incluem a interface de importação, leitor de ZIP em streaming compartilhado, extração da ordem de leitura EPUB, limites de recursos, cancelamento e novos testes de unidade. A refatoração também move o leitor CBZ para o helper compartilhado. Essas alterações estão sendo publicadas junto deste documento a pedido do usuário, mas **não foram validadas nem compiladas**.

Na interrupção, a última execução da suíte Angular ocorreu antes de finalizar os ajustes das expectativas: 101 de 103 testes passaram. Os dois casos apontaram divergências nas expectativas do teste (normalização de parágrafos para uma quebra de linha e mensagem do limite CBZ). As expectativas foram ajustadas depois, mas não havia nova validação. Esta seção preserva o contexto histórico do estado observado antes da retomada.

## Retomada executada — EXP-21A EPUB

- EPUB está integrado em `/reading-sources` como importação textual local. A extração respeita a ordem do spine, mantém separação de capítulos e representa ruby como texto entre parênteses. HTML/CSS/scripts, imagens e outros recursos não são renderizados, executados ou buscados.
- Limites atuais: ZIP de 64 MiB/2.000 entradas, arquivos de controle de 1 MiB, capítulo de 2 MiB, até 50 capítulos/32 MiB descompactados no spine e 200.000 caracteres. XML DTD/ENTITY, referências externas/absolutas, caminhos inseguros, caminhos duplicados e metadados/spine inválidos são recusados. Cancelamento interrompe a leitura; apenas snapshot textual explicitamente salvo pode persistir.
- Testes incluem spine linear e não linear, ruby, ZIP guardado e DEFLATE, XML/manifest/spine inválidos, origem externa/absoluta/escapada, entradas duplicadas, limites de capítulo/quantidade e cancelamento durante parsing e leitura do inflater. Regressões CBZ cobrem DEFLATE pelo helper ZIP compartilhado. QA de JPEG real, workers/CSP na WebView, formatos reais, OCR, acessibilidade e instalação permanece manual.
- `npm ci --ignore-scripts` restaurou dependências travadas no lockfile (551 pacotes; auditoria npm sem vulnerabilidades). `npm run check` passou: arquitetura 147 TypeScript/9 testes, Angular 111/111, Rust 89 ativos e 3 integrações opcionais ignoradas, além de lint/formatação/rustfmt/Clippy. `npm run build` e `npm run package` passaram. `scripts/build-mgba.ps1 -Configuration Release` passou com CTest 1/1.
- No primeiro teste, o linker acusou símbolo ausente no shim mGBA gerado. A causa foi artefato Release anterior ao código FFI atual; rebuild via script versionado resolveu o problema. Pacote unsigned NSIS: 29,43 MiB, SHA-256 `72B10F667480753682404F2F11001DBB83527AF6382E327697C37C425B2C5259`, `NotSigned`, não instalado/publicado.
- Relatório, `status.md`, acceptance matrix, PENDENCIAS e guia de QA registram esses resultados. EXP-21A continua PARCIAL até QA manual e integrações pendentes descritas no relatório.
- Commit criado: `df9d7e6 feat(reader): validate local EPUB text imports`. `git push origin main` recebeu HTTP 403 porque a credencial não tem permissão de escrita; o commit continua local e `main` está um commit à frente de `origin/main`.

## Pendências

### EXP-21A — leitor local

- Retomar o leitor EPUB local e rever segurança/resiliência do parser, ordem dos capítulos, arquivos ZIP malformados, caminhos duplicados/escapados, limites de descompactação e cancelamento.
- Validar novamente o leitor CBZ após a refatoração para o helper ZIP compartilhado. Os testes atuais não comprovam decodificação e conversão JPEG reais nem workers na WebView Tauri.
- Completar testes EPUB para metadados inválidos, limites de quantidade/tamanho, ordem do spine, caminhos externos/escapados e cancelamento durante leitura, conforme os contratos escolhidos.
- Verificar a integração da entrada EPUB e mensagens na tela `/reading-sources`.
- Executar, quando a implementação estiver pronta, as validações aplicáveis do repositório: `npm run check`, `npm run build` e `npm run package`. Registrar somente resultados realmente observados.
- Atualizar o relatório `docs/development/reports/KB-EXP-21A-reading-sources.md`, `docs/development/status.md`, `docs/development/acceptance-matrix.md`, `docs/qa/KotobaBoy-uso-e-roteiro-de-QA.md`, `docs/roadmap/expansao/PENDENCIAS.md` e o estado/prompt da EXP-21A para refletir EPUB sem apagar o histórico dos checkpoints anteriores.
- Gerar novamente pacote/inventário/hash somente se a validação e o package forem concluídos. O preview anterior de 29,47 MiB e hash `A776F2899A3B5857F57B95B1998A00C589C12BB3696D6870ED8F17F72F53F773` corresponde a PDF+CBZ, não ao estado EPUB atual.
- Manter QA manual desktop para o usuário: importar TXT, PNG, PDF, CBZ e EPUB; verificar OCR, japonês/ruby extraído, ordenação/navegação/posição, cancelamento, limites e erros recuperáveis; confirmar janela responsiva e CSP/worker no Tauri.
- O usuário fará QA manual depois. Pode manter o PC mutado nos testes funcionais; desmutar somente para confirmar som audível.

### Fases de expansão restantes

- Ler `docs/roadmap/expansao/PENDENCIAS.md`, `docs/development/status.md` e todos os prompts relevantes em `docs/roadmap/expansao/prompts/` antes de escolher a fase seguinte.
- Depois de estabilizar EXP-21A, continuar as fases incompletas na ordem e respeitando dependências expressas nos prompts. Não assumir que um prompt está concluído sem evidência local/CI correspondente.
- Em cada fase: implementar o escopo aprovado, adicionar/ajustar testes, atualizar relatório/status/matriz/QA, executar as validações aplicáveis e registrar resultados. O usuário autorizou commits e pushes por fase depois dessas validações.
- Preservar alterações existentes e não publicar releases ou instaladores. Pacotes de prévia continuam unsigned e não instalados/publicados até haver instrução específica.

## Prompt de retomada

```text
Retome o trabalho em D:\KotobaBoy a partir do commit/estado registrado em docs/roadmap/expansao/prompts/RETOMADA-EXP-21A-E-DEMAIS-FASES.md. Leia AGENTS.md e as instruções aplicáveis, inspecione git status, o diff e a documentação atual antes de editar. Preserve tudo que já existe.

Conclua primeiro EXP-21A: revise e valide a implementação EPUB que está no workspace, incluindo o helper ZIP compartilhado e a regressão do CBZ; corrija falhas reais, complete os testes necessários, atualize relatório, status, acceptance matrix, PENDENCIAS e o guia de uso/QA. Execute as validações necessárias, build e package para gerar evidência atualizada; não declare sucesso sem resultado observado. O usuário fará o QA manual final depois, então deixe no guia passos reproduzíveis para TXT, PNG, PDF, CBZ, EPUB, OCR, limites, erros, cancelamento, áudio e responsividade. O PC pode ficar mutado durante QA funcional; som audível requer desmutar.

Depois, percorra os prompts de expansão e pendências restantes em ordem de dependência, sem interromper para pedir confirmações de implementação já autorizada. Preserve decisões, alterações locais, limites de segurança e dados offline definidos no repositório. Trabalhe incrementalmente; em cada fase conclua implementação, testes/validações aplicáveis e documentação antes de criar commit e fazer push para origin/main. Não faça reset/clean destrutivo, não comite ROMs comerciais/BIOS/dados privados e não publique release. Ao final, entregue resumo conciso, commits, evidências, limitações e o roteiro de QA manual pendente.
```

## Execução após o estado inicial — 2026-12-03

- EXP-21A EPUB concluída localmente com testes, `npm run check`, build e package; commit `df9d7e6`. O push foi recusado pelo remoto com HTTP 403 (credencial sem acesso de escrita).
- EXP-20A avançou até exportação manual v2 de cartões, manifesto de seções e inclusão opt-in de frases de origem; testes/check/build passaram; commit `a9a105c`. Merge causal, revisão/histórico, companion mobile e janela secundária continuam bloqueados.
- Auditoria EXP-21B/21C manteve os adapters SNES/DS bloqueados por licenciamento, firmware/ABI e ausência de fixtures/build/testes; nenhum suporte foi anunciado ou core baixado.
- Revalidação EXP-22: `npm run check` e `npm run build` passaram; OCR worker 4/4 via venv e fixture sintética do benchmark 1/1. QA manual/áudio/acessibilidade, benchmark pareado, instalação limpa/upgrade e CI remoto seguem pendentes. EXP-23 permanece bloqueada e nada foi publicado.
- A branch local contém commits não enviados; o remoto não foi novamente tentado após o erro 403. Preserve esses commits até que credenciais de escrita válidas estejam disponíveis.

- EXP-20A avançou novamente: janela Tauri companion de leitura com estado OCR limitado e análise local implementada; check/build passaram. Mobile/PWA, pacote ampliado e merge causal de revisões continuam pendentes. QA físico da janela fica para a rodada manual final do usuário.

- EXP-20A avançou nesta retomada: geometria física da janela companion é persistida localmente, restaurada/clampada aos monitores conectados e recentralizada quando o monitor anterior não existe. Testes de geometria passaram 3/3; `npm run check` passou (154 arquivos TypeScript, arquitetura 9/9, Angular 118/118 e workspace Rust) e `npm run build` passou Angular production/Tauri Release. QA físico de monitores/DPI/WebView ainda fica para o usuário.
- Revalidação EXP-22/23 desta retomada: `npm run check`, `npm run build` e `npm run package` passaram. A prévia NSIS local tem 29,41 MiB, SHA-256 `444115D371E35A2A62DC21E7E3AD76C04BD9667F289C593636782BF78A1BD59C`, `NotSigned`; não foi instalada nem publicada. EXP-22 permanece parcial por gates humanos/CI e EXP-23 bloqueada. A branch `main` está cinco commits à frente de `origin/main`; não repetir push após HTTP 403 de permissão.
- EXP-21A avançou com integração ao caderno e TTS: tokens analisados podem iniciar cartão por perfil, com verso manual e frase de origem opt-in; a fala reutiliza voz japonesa local, volume configurado e cancelamento apenas da reprodução iniciada pelo leitor ao fechar a página. Teste focado da página após TTS passou 6/6; suíte do leitor no checkpoint de cartões 39/39. `npm run check` passou (155 TS, 9 regras, Angular 120/120 e Rust workspace), `npm run build` e `npm run package` passaram. Prévia local NSIS unsigned 29,40 MiB, SHA-256 `1739300820C2EAFCC68BBE60F9F13B5FB990DEDD7C5449023BDD67085E8DFDDC`, não instalada/publicada. Commits: `f4270ec` (cartões) e `592b9bf` (TTS/documentação); branch local oito commits à frente. Push segue sem tentar por HTTP 403 anterior.

- EXP-21A avançou com tradução local opt-in da frase do token no leitor. Descoberta de modelos Ollama só ocorre após consentimento; contexto de jogo, história e glossário ficam desativados e a tradução não é persistida. Troca de fonte/cancelamento descarta retorno obsoleto. Os comandos Tauri de consulta de modelo e tradução/SQLite usam `spawn_blocking`; testes cobrem cancelamento compartilhado, IDs limitados e fila pré-início limitada.
- Validação observada: leitor focado 39/39; testes Rust adicionados 3/3; `npm run check` passou (155 TS, arquitetura 9/9, Angular 120/120 e workspace Rust; três integrações live OCR/Ollama ignoradas); `npm run build` e `npm run package` passaram. Aviso já conhecido: SCSS do emulador 10,90 KiB/8 KiB.
- Preview unsigned NSIS x64: 29,49 MiB / 30.925.205 bytes, SHA-256 `4C4D56C5C86605EC234DF1BE5F8ED6F9DD9DEAAAF583EE706B0C3722FBC41538`, `NotSigned`, não instalado/publicado. EXP-21A, EXP-22 e EXP-23 continuam parciais/bloqueadas por QA manual, CI remoto e gates de release. O roteiro de Ollama foi acrescentado ao guia. Push continua sem nova tentativa após HTTP 403.


- EXP-20A avançou com companion PWA browser-only: rota mobile com importação/exportação manual de cartões v1/v2, revisão de quatro notas offline, persistência por origem em `localStorage` e eventos locais com id/parent causal. Conteúdo repetido é deduplicado; payload conflitante com o mesmo ID é rejeitado. Guard bloqueia rotas desktop antes de carregar componentes Tauri. Service worker foi gerado com shell de 6 arquivos, chunks lazy e zero data groups. Build estático requer origem HTTPS/fallback SPA; não foi hospedado, instalado em dispositivo, servido pela LAN ou sincronizado com desktop.
- `npm run check` passou: arquitetura 163 TS/9 testes, Angular 128/128, lint/formato/rustfmt/Clippy/workspace Rust; três integrações live OCR/Ollama ignoradas. `npm run package` passou; prévia unsigned 29,47 MiB/30.905.235 bytes, SHA-256 `93F8A9D20E3368F5426E59977A52F80F262F158202FCE1264B127DEB9A4073E2`, `NotSigned`, não instalada/publicada. A revisão mobile não é transferida no pacote; pareamento e merge causal continuam bloqueados. EXP-20A parcial.

- EXP-20A follow-up causal mobile-to-mobile: pacote de revisão JSON v1 exporta cartões/eventos; frase de origem opt-in. Importação une cadeias causais lineares, deduplica eventos idênticos, recalcula a agenda e rejeita ramos concorrentes ou IDs conflitantes sem mutação. Foco: 10/10 testes companion e guard 2/2. Full `npm run check` passou (Angular 132/132, arquitetura 163/9, workspace Rust; 3 integrações live ignoradas); `npm run package` passou. Preview NSIS unsigned 29,52 MiB/30.957.033 bytes, SHA-256 `11F472D6C7FB0238D739A153BFFB463CC483BB3A7DCB5F6E42CF70A867C8F22D`, `NotSigned`, não instalado/publicado. Não atualiza SRS desktop, não corrige relógio divergente e não oferece pareamento/resolução de conflito. Host HTTPS, dispositivo, modo avião e acessibilidade seguem para QA manual; EXP-20A parcial.

- EXP-20A follow-up de vocabulário: `/vocabulary` exporta resultados filtrados em pacote versionado sem IDs de banco/SHA de ROM; origem é opt-in. O companion importa, deduplica e consulta o conteúdo offline. O backup causal PWA também inclui vocabulário. Testes mobile 12/12, exportador 3/3, guard 2/2; `npm run check` passou (166 TS, Angular 137/137, arquitetura 9/9, Rust workspace; três integrações live ignoradas) e `npm run package` passou. Preview NSIS unsigned 29,55 MiB/30.980.872 bytes, SHA-256 `97D76C78E81510FCBDCEBB36E4DCD71CFE18CD862D3945EA7561BE93B3588DFD`, `NotSigned`, não instalado/publicado. Sem histórico de jogo, SRS no desktop, pareamento ou rede; QA de dispositivo pendente; EXP-20A parcial.

- EXP-20A follow-up de histórico selecionado (2026-12-03): `/analysis` exporta texto de diálogos explicitamente selecionados em pacote separado para a PWA; cada entrada usa texto corrigido ou, sem correção, OCR bruto. Limites: 500 itens, 10.000 caracteres por item e 2 MiB. O pacote não carrega IDs, hashes de ROM, sessão, metadados/recortes de captura ou traduções e fica fora do backup causal de revisão. Companion/vocabulário/histórico focado 19/19; `npm run check` passou (169 TS, arquitetura 9/9, Angular 141/141, workspace Rust; 3 integrações live ignoradas). `npm run package` passou: 29.47 MiB/30,904,378 bytes, SHA-256 `CC7C9A47E6FEF620096B70E599B78C76BF5F1FD7155FA0123A100DA27F72679E`, `NotSigned`, não instalado/publicado. EXP-20A continua parcial; QA móvel/HTTPS/offline/acessibilidade, merge de SRS desktop e resolução assistida pendentes. Nenhum push após HTTP 403.
- Auditoria dos gates restantes: EXP-21B continua BLOQUEADA (não há autorização de uso comercial/decisão de licença para SNES9x nem integração GPLv3 de bsnes); EXP-21C continua BLOQUEADA (revisão de distribuição GPLv3, firmware DS autorizado e fixtures/build de duas telas não disponíveis). Nenhum core, BIOS, firmware ou ROM foi baixado/integrado. EXP-22 foi revalidada localmente após o último código: check passou (169 TS, arquitetura 9/9, Angular 141/141, Rust; 3 integrações live ignoradas), package passou com unsigned NSIS de 29,47 MiB/30.904.378 bytes, SHA-256 `CC7C9A47E6FEF620096B70E599B78C76BF5F1FD7155FA0123A100DA27F72679E`; CI remoto, dispositivo/áudio/acessibilidade, instalação limpa/upgrade e benchmark pareado continuam pendentes. EXP-23 não pode publicar sem esses gates, assinatura e revisão de licenças. Branch local permanece sem push após HTTP 403.
