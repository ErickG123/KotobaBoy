# KB-EXP-20A — Segunda tela e companion mobile

**Status: PARCIAL — janela companion desktop e PWA de revisão offline implementados; QA móvel e transferência causal bloqueados.**

## Evidência de bloqueio

- A janela secundária Tauri `companion` agora é criada sob demanda pela janela `main`, reutiliza o mesmo runtime e não cria outro core. A tela é somente leitura, fecha sem encerrar o jogo e recebe estado limitado em memória; falta QA de múltiplos monitores/DPI/fechamento na WebView instalada.
- Não há PWA nem target Android/iOS. O pacote manual v2 cobre apenas cartões e sua seleção explícita de texto de origem; vocabulário, capturas/histórico, revisão SRS e relações causais ainda não podem ser transferidos.
- Sincronização por rede/pareamento exigiria autenticação, revogação, proteção de canal, identidade causal de revisões e teste real. Nada disso está implementado; expor a aplicação na LAN seria inseguro.

## Implementação parcial: pacote portátil de cartões

`/study` exporta um pacote JSON v2 com `StudyTransferManifest` versionado. O manifesto declara `sections: ["cards"]`, data e se o texto de origem foi incluído. Por padrão, as frases de origem são omitidas; a pessoa precisa marcar **Incluir frases de origem selecionadas no pacote JSON/CSV** para exportá-las no JSON/CSV. O pacote não contém perfil, SHA/ID de ROM, IDs de diálogo, agenda ou histórico SRS. A importação continua aceitando pacotes v1 já existentes e valida o manifesto v2; pacote que contradiz a flag de texto é recusado. TSV Anki nunca recebe frase de origem.

Essa implementação não é o pacote companion completo: não transfere vocabulário, capturas, histórico, notas, favoritos ou revisões. O estado do cartão/SRS também não é copiado.

## Decisão e bloqueios restantes

Não abrir portas, iniciar um segundo core, exportar dados privados por QR ou simular sincronização. Antes de transferir revisão, é necessário persistir IDs e causalidade por evento, mapear cartões entre bases e apresentar conflitos de revisão concorrente sem last-write-wins. Para desbloquear mobile: escolher e testar um target real, expandir o pacote a dados explicitamente selecionados, construir leitura/revisão offline e validar importação idempotente. Pareamento/rede fica bloqueado até autenticação, revogação e canal seguro serem comprovados. A janela secundária segue independente, somente leitura do runtime e sem encerrar o jogo quando fechada.

Não houve QA em múltiplos monitores, DPI ou dispositivo móvel; nenhum serviço de rede foi criado. EXP-00 continua com QA manual reservado ao usuário.

## Validação local desta implementação parcial — 2026-12-03

- `npm test -- --watch=false --include='src/app/features/study/utils/study-export.util.spec.ts'`: passou 5/5, incluindo omissão padrão, opt-in de texto, inconsistência de manifesto, import v1 e formatos CSV/Anki.
- `npm run check`: passou (147 arquivos de arquitetura, testes de arquitetura 9/9, Angular 113/113, Rust workspace 89 ativos/3 integrações opcionais ignoradas, lint/formatação/rustfmt/Clippy).
- `npm run build`: passou com Angular production e Cargo/Tauri Release locked; aviso SCSS existente no emulator (10,90 KiB/8 KiB).
- `git diff --check`: sem erros de whitespace nas alterações desta fase.
- QA manual de import/export em desktop/mobile ainda não foi feito.

## Retomada — janela secundária Tauri — 2026-12-03

A janela `companion` é aberta pelo comando Tauri a partir do emulador e reaproveita o runtime único. O painel lê apenas pela janela secundária e recebe pelo evento `companion-state` uma cópia limitada de `SecondaryWindowState`: schema, sessão, captura, revisão monotônica, SHA da ROM, texto OCR e instante. O conteúdo é somente de memória; imagem, áudio, comandos do emulador e persistência não atravessam essa interface. Eventos antigos são descartados; o listener é liberado quando a tela é destruída. Fechar a janela secundária não executa flush nem encerra o runtime principal.

O painel faz análise japonesa local e apresenta leitura/lema/POS dos tokens. A API Tauri permanece centralizada no `TauriBridgeService`; Rust valida origem por label, tamanho, hash e versão e mantém o lock apenas ao copiar snapshot. A janela salva localmente posição e tamanho físicos; ao restaurar, limita a geometria ao monitor disponível e centraliza se o monitor salvo não estiver conectado. A capacidade continua parcial: painel somente leitura, sem escrita/controle do jogo, mobile/PWA, pacote ampliado de vocabulário/histórico ou merge causal de revisões.

Validação observada:

- `cargo test -p kotobaboy-desktop --locked companion -- --nocapture`: passou 3/3 testes de estado, limites, hash e rejeição de revisão stale/duplicada.
- `npm run check`: passou (arquitetura 151 arquivos TypeScript, 9/9 regras, Angular 115/115, format/lint, rustfmt, Clippy e workspace Rust; 3 integrações live opcionais ignoradas).
- `npm run build`: passou Angular production e Tauri Release locked. Aviso SCSS existente `emulator.page.scss` 10,90 KiB/8 KiB.
- `git diff --check`: passou.

## Retomada — geometria persistida — 2026-12-03

A janela companion agora persiste localmente sua geometria física no armazenamento do WebView, com debounce de eventos de movimento/redimensionamento. Ao reabrir, a posição é limitada à área de um monitor conectado; se o monitor anterior não existir, a janela é centralizada no primeiro monitor disponível. Geometria inválida ou menor que o mínimo é descartada. Foram adicionados testes para dados inválidos, clamp de posição parcialmente fora da tela e fallback após desconexão do monitor.

Validação observada nesta retomada:

- `npm run check`: passou; arquitetura 154 arquivos TypeScript, 9/9 regras, Angular 118/118, lint/formato, rustfmt/Clippy e workspace Rust. Duas integrações live opcionais do Ollama e uma integração live opcional do OCR foram ignoradas por dependerem de serviços locais.
- `npm run build`: passou Angular production e Tauri Release locked; permanece o aviso conhecido de SCSS em `emulator.page.scss` (10,90 KiB/8 KiB).
- A suíte unitária do layout passou 3/3; o build inclui a integração Tauri. Não houve QA físico de múltiplos monitores, DPI nem WebView instalada.

QA manual ainda necessário: abrir a segunda janela com ROM homebrew autorizada; observar captura/OCR novo e alteração manual; trocar ROM enquanto OCR termina; fechar/reabrir a janela e confirmar jogo/áudio continuam; testar dois monitores, DPI, desencaixe do monitor e comportamento de foco. Não foi feita validação visual em WebView nesta implementação.


## Atualização — PWA companion com revisão offline local — 2026-12-03

A implementação anterior desta seção registrava ausência de PWA; este complemento atualiza aquele estado. A build web agora inclui `/companion-mobile`, manifesto e Angular service worker. No navegador, um guard de rota impede que telas ligadas ao Tauri sejam carregadas; não há servidor LAN, endpoints, pareamento ou sync. O service worker pré-carrega seis arquivos do shell e baixa chunks quando necessários; o `ngsw.json` tem zero data groups. A saída estática fica em `apps/desktop/dist/desktop/browser` e requer host HTTPS com fallback de navegação para `index.html` em `/companion-mobile`. Nenhum host foi configurado/publicado.

O companion importa pacotes v1/v2 de cartões, limita arquivo a 2 MiB/1.000 cartões e armazenamento a 4 MiB, revisa offline com as quatro notas e algoritmo local compatível com o desktop, e grava eventos com IDs, deviceId e parentEventId em `localStorage` da origem. Reimportação de mesmo conteúdo é idempotente; conteúdo divergente com o mesmo ID é recusado sem substituir o estado. O pacote de cartões continua omitindo texto de origem por padrão.

O caderno desktop `/vocabulary` agora exporta os resultados filtrados para pacote versionado do companion, no limite de 1.000 itens/2 MiB. Surface, lema e leitura são enviados sem IDs do banco nem SHA de ROM; frase de origem permanece `null` por padrão e exige opt-in. O mobile importa e apresenta os itens offline. A seção `vocabulary` também participa do backup causal mobile, respeitando o mesmo opt-in e dedupe local.

Evidências observadas:

- O segundo arquivo, `kotobaboy-mobile-study-sync` v1, faz backup/import manual entre companions mobile. Inclui cartões, vocabulário e eventos causais; texto de origem só entra com opt-in. A importação une uma cadeia linear, é idempotente para eventos idênticos e recalcula a agenda pela sequência causal em vez de confiar no valor do arquivo. Timestamps usam segundos Unix UTC; ordem dos eventos usa `parentEventId`, então relógio local incorreto pode alterar vencimentos, mas não reordena o histórico. IDs repetidos com conteúdo diferente, cartões divergentes, cadeia truncada e ramos concorrentes são recusados antes de salvar; a mensagem orienta preservar ambos os backups e continuar em um dispositivo. Limites: 1.000 cartões, 2.000 itens de vocabulário, 20.000 eventos, 2 MiB por pacote.
- Esse backup é aceito apenas pelo companion mobile e não atualiza a agenda SRS do desktop. Não existe pareamento/autenticação, criptografia do arquivo, revogação ou transporte de rede. O usuário transfere o arquivo por meio próprio e deve mantê-lo privado. O histórico continua em `localStorage`; limpar os dados do site remove a cópia local.
- Testes focados do companion: 12/12, cobrindo export/import entre dispositivos, vocabulário, idempotência, extensão causal, ramo concorrente sem alteração, texto opt-in, agenda recalculada e relógio que retrocede. Exportador de vocabulário: 3/3. Guard browser/Desktop: 2/2. `npm run check` passou: 166 TypeScript, arquitetura 9/9, Angular 137/137, lint/formato/rustfmt/Clippy/workspace Rust; três integrações live locais opcionais foram ignoradas.
- `npm run package` passou. NSIS x64 unsigned: 29,55 MiB (30.980.872 bytes), SHA-256 `97D76C78E81510FCBDCEBB36E4DCD71CFE18CD862D3945EA7561BE93B3588DFD`, Authenticode `NotSigned`; não instalado nem publicado.
- Build gerou `ngsw-worker.js`, `manifest.webmanifest` e dois grupos de assets (shell: 6 arquivos pré-carregados; chunks: 31 arquivos por demanda; 0 grupos de dados). Isso comprova os artefatos gerados, não instalação/offline em dispositivo real.
- `git diff --check` passou. Não foram validados dispositivo Android/iOS, origem HTTPS, modo avião, leitor de tela, atualização/remoção do service worker ou recuperação após limpeza/quota. O sync causal manual entre PWAs foi implementado; resolução de ramos concorrentes e importação do histórico mobile no desktop permanecem pendentes. EXP-20A continua PARCIAL.

## Follow-up — exportação seletiva de textos do histórico para mobile — 2026-12-03

A tela `/analysis` agora permite marcar diálogos individualmente e exportar um pacote `kotobaboy-mobile-history` v1. O conteúdo inclui apenas texto corrigido atualmente exibido; quando não existe correção salva, usa o texto OCR bruto. A exportação limita-se a 500 entradas, 10.000 caracteres por entrada e 2 MiB no pacote. O usuário precisa selecionar diálogos e acionar a exportação; não há exportação automática ou envio em segundo plano.

A projeção deixa de fora ID de diálogo, hash da ROM, IDs de jogo/sessão, metadados de OCR/captura, recortes e traduções. A PWA importa os itens localmente e os apresenta mesmo offline. O pacote de histórico é separado do backup causal de revisão e não participa do merge de cartões/vocabulário/eventos. O texto selecionado pode conter dados pessoais; ele só é incluído após seleção/exportação explícita e o arquivo continua sob controle do usuário.

Validação observada nesta etapa:

- Suíte focada do companion, exportador de vocabulário e exportação do histórico: 19/19 testes.
- `npm run check`: passou com 169 arquivos TypeScript, 9 regras de arquitetura, Angular 141/141, lint/formatação e workspace Rust; três integrações live OCR/Ollama opcionais foram ignoradas por dependerem de serviços locais.
- `npm run package`: passou; NSIS x64 unsigned, 29,47 MiB (30.904.378 bytes), SHA-256 `CC7C9A47E6FEF620096B70E599B78C76BF5F1FD7155FA0123A100DA27F72679E`, Authenticode `NotSigned`, não instalado/publicado.
- O build gerou service worker com shell de seis arquivos, chunks lazy e zero data groups; isso não comprova instalação ou operação offline em um aparelho real.
- `git diff --check`: passou. QA de dispositivo/host HTTPS/modo avião/leitor de tela ainda fica para o usuário. A fase continua PARCIAL; não há importação do histórico para o desktop nem pareamento/rede.

## Revalidação na retomada — 2026-12-03

Após schema v24, `npm run check` passou (182 TypeScript, arquitetura 9/9, Angular 164/164 e workspace Rust) e `npm run build` passou (Angular production e Tauri Release locked). Os pacotes unsigned previamente relatados são checkpoints históricos; não foram regenerados nesta revalidação. Artefatos PWA/service worker são gerados, mas isso não prova instalação HTTPS, operação em modo avião ou comportamento num dispositivo.

O companion mantém transferência manual de arquivos versionados, filtros de conteúdo e merge causal linear; ramos concorrentes são recusados sem mutação. Texto de origem requer opt-in e pacote de histórico selecionado é separado do backup causal. EXP-20A permanece **PARCIAL**: sem pareamento/transporte autenticado, merge desktop, importação de histórico ao desktop e QA mobile/segunda tela real.
