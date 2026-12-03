# KB-EXP-20A — Segunda tela e companion mobile

**Status: PARCIAL / MOBILE E SYNC BLOQUEADOS.** Foi acrescentada uma primeira base de pacote portátil manual para cartões, mas não foi implementada uma janela Tauri secundária, PWA/mobile nem sincronização de revisões.

## Evidência de bloqueio

- O app atualmente registra uma janela Tauri principal e não possui segundo runtime de janela nem contrato tipado de estado/capture event entre janelas.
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
