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

O companion importa pacotes v1/v2 de cartões, limita arquivo a 2 MiB/1.000 cartões e armazenamento a 4 MiB, revisa offline com as quatro notas e algoritmo local compatível com o desktop, e grava eventos com IDs, deviceId e parentEventId em `localStorage` da origem. Reimportação de mesmo conteúdo é idempotente; conteúdo divergente com o mesmo ID é recusado sem substituir o estado. O pacote de saída contém somente cartões; texto de origem continua opt-in. Eventos e estado SRS do mobile não são exportados/importados nem mesclados ao desktop. Limpar dados do navegador remove também a revisão local; manter export de cartões não faz backup do histórico móvel.

Evidências observadas:

- Testes do companion: 6/6; testes do guard de rota browser/Desktop: 2/2. `npm run check` passou: 163 arquivos TypeScript, 9/9 testes de arquitetura, Angular 128/128, lint/formato/rustfmt/Clippy/workspace Rust; três integrações live locais opcionais foram ignoradas.
- `npm run package` passou. O NSIS x64 unsigned tem 29,47 MiB (30.905.235 bytes), SHA-256 `93F8A9D20E3368F5426E59977A52F80F262F158202FCE1264B127DEB9A4073E2`, Authenticode `NotSigned`; não instalado nem publicado.
- Build gerou `ngsw-worker.js`, `manifest.webmanifest` e dois grupos de assets (shell: 6 arquivos pré-carregados; chunks: 31 arquivos por demanda; 0 grupos de dados). Isso comprova os artefatos gerados, não instalação/offline em dispositivo real.
- `git diff --check` passou. Não foram validados dispositivo Android/iOS, origem HTTPS, modo avião, leitor de tela, atualização/remoção do service worker ou recuperação após limpeza/quota. EXP-20A continua PARCIAL e pareamento/merge causal permanece bloqueado.
