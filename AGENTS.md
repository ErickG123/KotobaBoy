# Instruções do repositório KotobaBoy

## Projeto

Aplicativo desktop local-first para aprender japonês com jogos GB/GBC/GBA. Frontend Angular standalone com TypeScript strict e SCSS; shell Tauri 2; Cargo workspace Rust; mGBA nativo isolado por C ABI/Rust FFI; SQLite local; Lindera e worker Python isolado para OCR. Windows x64 é o primeiro alvo, com portabilidade preservada. Não implemente CPU/PPU próprios.

## Arquitetura e convenções

- Organize Angular por domínio/feature. `core` contém infraestrutura transversal; `shared` contém recursos genéricos realmente reutilizados; `features` mantém UI, modelos e regras do domínio próximo aos consumidores.
- Componentes visuais usam arquivos externos: `.component.html`/`.component.scss` para componentes e `.page.html`/`.page.scss` para páginas. O SCSS pode ser omitido quando não houver estilo próprio. Não use template ou estilos inline em TypeScript, atributo HTML `style="..."`, `innerHTML` para construir UI ou strings TS como HTML.
- Bindings de estilo computados são permitidos quando necessários para geometria, proporções ou progresso dinâmico; mantenha estilos visuais em SCSS.
- Toda `interface` de produção fica em arquivo `.model.ts` semântico e próximo ao domínio. Exceções: `.d.ts`, código gerado e fixtures/specs de teste. Use `.model.ts` para contratos e aliases de modelo; tipos locais simples podem ficar junto à função quando isso não for uma interface de domínio.
- Use nomes kebab-case e sufixos semânticos existentes (`.page.ts`, `.component.ts`, `.service.ts`, `.model.ts`, `.util.ts`, `.routes.ts`, `.spec.ts`, entre outros). Não crie abstrações, diretórios ou barrels sem consumidores reais.
- `features` podem depender de `core` e `shared`; `core` pode usar contratos genéricos de `shared`; `shared` não depende de `core` ou `features`. Uma feature não importa detalhes privados de outra; componha fluxos no app ou exponha contratos públicos com justificativa. Evite ciclos.
- Componentes cuidam da apresentação, interação e estado visual; serviços/adapters coordenam integração e efeitos quando houver fronteira concreta. Não introduza stores globais, facades ou repositories por convenção.
- Extraia uma função quando ela tiver consumidores reais ou uma regra pura relevante que mereça teste isolado; mantenha helpers triviais e de uso único privados no arquivo. Compartilhamento entre arquivos da mesma feature fica na feature; `shared` exige comportamento genérico comprovado e consumidores de domínios distintos. Tamanho é um sinal de complexidade, nunca critério isolado para dividir.
- Use `.util.ts` para funções puras, `.mapper.ts` para conversões relevantes, `.validator.ts` para validação, `.factory.ts` para criação com invariantes e `.adapter.ts` para fronteiras externas. Mantenha DI, estado compartilhado, IPC, persistência, recursos e lifecycle em serviços/adapters; não transforme helpers em serviços por convenção.
- Mantenha interfaces de produção em `.model.ts` semântico e próximo do domínio. Preserve separados modelos de domínio, contratos externos, persistência e apresentação; campos coincidentes não provam equivalência. Teste funções extraídas para comportamento normal, limites, entradas inválidas e preservação/imutabilidade relevante, sem reduzir a cobertura existente.
- Centralize o acesso Angular à API Tauri em `core` ou em adapters de feature. Tipifique contratos IPC, trate erros e libere listeners. Não exponha implementações Rust nos componentes.
- Mantenha Rust seguro por padrão. Restrinja `unsafe` ao adapter FFI e documente invariantes, ownership, lifetimes e threading. Comandos Tauri delegam regras de domínio e acesso complexo a módulos/crates coesos. Preserve isolamento do mGBA.
- Organize Rust por responsabilidade e mantenha tipos fortemente relacionados juntos; não crie um arquivo para cada struct nem módulos globais heterogêneos (`common`, `structs`, `enums`). Prefira funções/tipos privados, `pub(super)` ou `pub(crate)` e exponha APIs entre crates somente por contratos de domínio explícitos. Não crie crate `common` indiscriminado, traits especulativas, `Arc<Mutex<_>>` ou clones para facilitar extrações.
- Extraia módulos quando uma responsabilidade concreta (por exemplo, migrations SQLite, protocolo OCR ou saída de áudio) possuir coesão e consumidores próprios. Preserve ownership, lifetimes, transações, serialização, ordem de lifecycle e semântica de concorrência. Tamanho localiza candidatos, mas não decide a divisão; não amplie visibilidade para contornar encapsulamento.
- Mantenha OCR Python isolado, com protocolo tipado, dependências fixadas e testes. Não mova processamento entre Rust e Python sem motivo técnico.
- UI em pt-BR, japonês preservado e ícones em vez de emojis. Preserve o Design System, acessibilidade e funcionamento do emulador.

## Regras permanentes de áudio e OCR

- Não execute OCR, tradução, persistência ou I/O no loop/thread do mGBA. Copie o framebuffer para um snapshot próprio e libere o core antes de processá-lo; associe resultados à sessão que originou a captura.
- Comandos Tauri de inferência devem ser assíncronos e mover trabalho bloqueante para worker limitado (`spawn_blocking` ou mecanismo equivalente). Preserve o worker Python persistente, limites de concorrência, timeout, cancelamento e encerramento controlado; não mantenha locks durante inferência ou I/O.
- O callback de áudio deve apenas consumir PCM e preencher o buffer de saída; não execute IPC, alocações recorrentes, banco, OCR, logging bloqueante ou locks evitáveis nele. Mantenha buffers limitados e descarte áudio obsoleto ao pausar, resetar, carregar estado ou trocar ROM.
- Configure o mGBA com volume de origem não silencioso; controles de volume e mute do usuário pertencem à saída de áudio. Samples produzidos não provam reprodução audível: registre separadamente o teste de dispositivo/saída.
- Não transporte PCM continuamente por IPC para reprodução se houver uma saída nativa adequada; preserve a arquitetura existente até uma migração de backend ser tecnicamente necessária e validada.

## Trabalho e segurança

- Leia estas instruções e as instruções locais aplicáveis antes de editar. Inspecione `git status`, código, documentação e toolchains; preserve todas as alterações locais. Não use reset/clean destrutivo nem faça commit/push sem pedido.
- Prefira versões estáveis, dependências lockadas e fontes oficiais. Não instale dependências globais sem necessidade nem baixe scripts/binários não revisados.
- ROMs, saves, frames e dados pessoais permanecem locais. Não baixe/distribua/commite ROMs comerciais ou BIOS proprietárias. Sem telemetria por padrão. Não inclua dados privados em logs ou relatórios.
- Tauri usa capabilities mínimas, CSP e sem acesso genérico remoto a shell/filesystem. Não bloqueie a thread de UI; use filas limitadas e cancelamento para trabalho assíncrono.
- Não use `any`, assertions inseguras, `@ts-ignore`, mocks como evidência de integração real ou `unwrap()`/`expect()` em caminhos Rust recuperáveis de produção. Não remova testes para fazer validação passar.
- Faça alterações incrementais e justificadas. Atualize documentos afetados, crie testes para comportamentos novos e execute as validações aplicáveis. Registre comandos e resultados reais, limitações e próximos passos em relatório `docs/development/reports/KB-XX.md` e atualize `docs/development/status.md`.

## Comandos

Na raiz:

```powershell
npm run check:architecture
npm run test:architecture
npm run lint
npm test -- --watch=false
npm run rust:fmt
npm run rust:clippy
npm run rust:test
npm run build
```

`npm run check` agrega doctor, regras arquiteturais, lint, testes Angular, rustfmt, Clippy e testes do workspace. O build Tauri/native também depende do toolchain Windows indicado em `docs/development/toolchain.md`.

## Fonte de verdade complementar

- Organização e regras arquiteturais: `docs/architecture/code-organization.md`.
- Visão e limites do produto: `docs/architecture/overview.md` e ADRs próximos.
- Estado, evidências e pendências: `docs/development/status.md`, acceptance matrix e relatórios em `docs/development/reports/`.
- O verificador executável em `apps/desktop/scripts/check-architecture.mjs` e as regras ESLint são os controles automatizados; instruções orientam agentes, mas não substituem validação.
