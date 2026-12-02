# KB-ARCH-01 — Auditoria de arquitetura e organização

## Registro inicial antes das alterações

Data: 2026-12-02. Branch observada: `main`. O workspace já continha alterações locais em `.github/workflows/windows.yml`, README, shell e estilos Angular, scripts e documentação, além de novas features/configurações ainda não rastreadas. Essas alterações foram preservadas e consideradas parte da implementação auditada.

### Inventário quantitativo inicial

Varredura AST com TypeScript 6.0.2 em `apps/desktop/src/app`, excluindo specs:

| Indicador | Antes |
|---|---:|
| Arquivos TypeScript de aplicação | 22 |
| Componentes Angular | 13 |
| Templates inline | 11 |
| Blocos de estilos inline | 11 |
| Interfaces fora de arquivos `.model.ts` | 15 |
| Dependências circulares | A medir pela validação AST adicionada nesta atividade |
| Violações entre camadas | A medir pela validação arquitetural adicionada nesta atividade |

As 15 interfaces estavam em `app.ts`, no agregado `core/models/kotobaboy.models.ts`, em `core/utils/pcm-audio.ts` e em `ocr-image.ts`. O workspace usa páginas Angular feature-based, serviços compartilhados em `core`, controles reutilizáveis em `shared`, Cargo workspace, um crate sys/adapter para mGBA, e um worker Python isolado. Não havia arquivos de instrução de agentes além do `AGENTS.md` raiz; não foi encontrado `.agents/`, `.agent/`, `.codex/`, `.claude/`, `.cursor/` ou instrução Copilot.

### Achados qualitativos iniciais

- O shell usa templates externos; o componente do emulador principal também usa arquivos externos. Os outros 11 componentes detectados ainda mantinham template e estilo no TypeScript.
- `EmulatorPage` (949 linhas) e `JapaneseLearningPanelComponent` (918 linhas) são os maiores componentes e combinam vários grupos de estado/interações. `LibraryPage` (586), `HomePage` (491), `HistoryPage` (410) e `SettingsPage` (340) merecem revisão por fronteiras naturais; tamanho isolado não foi usado como justificativa para extrações especulativas.
- `kotobaboy.models.ts` mistura contratos de saúde, biblioteca, NLP, dicionário, OCR, histórico, tradução e vocabulário.
- O `TauriBridgeService` concentra o acesso ao pacote Tauri, mas a coordenação de operações continua em páginas de feature. O `main.rs` de Tauri é extenso; o adaptador mGBA está isolado em `emulator-mgba`/`emulator-mgba-sys` e o worker Python tem arquivo principal e testes próprios.
- O workflow existente cobre lint, testes e build, porém ainda não tinha uma etapa explícita de validação arquitetural.
- A saída inicial de `rg --files` incluiu dependências, ambientes virtuais e artefatos nativos gerados; esses caminhos foram removidos das contagens e não foram considerados fonte do produto.

Este registro preserva a linha de base anterior às alterações. As seções seguintes registram as correções, métricas finais, evidências e pendências desta atividade.

## Alterações realizadas

### Angular e modelos

- Extraí templates e estilos inline de 11 componentes para pares de arquivos externos. Páginas usam `*.page.html`/`*.page.scss`; componentes reutilizáveis usam `*.component.html`/`*.component.scss`. O shell raiz foi renomeado de `app.ts`/`app.html`/`app.scss` para `app.component.ts`/`app.component.html`/`app.component.scss` e suas referências foram atualizadas.
- Separei `kotobaboy.models.ts` em modelos por domínio: saúde, jogos/ROMs, preferências, imagem OCR, vocabulário, análise japonesa, pacote de áudio PCM e histórico de diálogos. Os tipos de OCR e PCM foram movidos junto às utilidades relacionadas e imports atualizados. Contratos Tauri/Rust permaneceram inalterados.
- Prettier padronizou a árvore `apps/desktop/src` e os scripts AST. Nenhum valor visual ou comportamento foi intencionalmente redesenhado.

### Governança e verificações

- Atualizei `AGENTS.md` como fonte principal curta para o projeto e registrei `.github/copilot-instructions.md` como ponte para o mecanismo de instruções do GitHub Copilot. Não havia `.agents/`, `.agent/`, `.codex/`, `.claude/` ou `.cursor/`; os prompts históricos em `docs/development/phases/` continuam sendo documentação de fase, não outra fonte ativa de regras.
- Documentei limites e nomenclatura em `docs/architecture/code-organization.md` e acrescentei a referência no README.
- Implementei `apps/desktop/scripts/check-architecture.mjs` com TypeScript Compiler API, resolução de imports relativos, grafo de ciclos e parser Angular para templates. O checker cobre templates/estilos inline, interfaces fora de `.model.ts`, nomes/sufixos de componente e assets, imports nativos Tauri em componentes, dependências proibidas, ciclos, atributos `style` estáticos e erros de parse Angular. Bindings dinâmicos de estilo continuam válidos.
- `apps/desktop/scripts/check-architecture.test.mjs` contém nove casos positivos/negativos. ESLint Angular usa `component-max-inline-declarations` com limite zero para templates e styles. O comando arquitetural, os testes e o `format:check` foram adicionados a scripts de workspace e ao workflow Windows.
- `docs/development/status.md` registra a evidência e o estado parcial.

## Medições finais

| Indicador | Antes | Depois |
|---|---:|---:|
| Componentes Angular de produção | 13 | 13 |
| Templates externos em componentes | 2 | 13 |
| Folhas de estilo externas em componentes | 2 | 13 |
| Templates inline | 11 | 0 |
| Estilos inline em decorators | 11 | 0 |
| Interfaces de produção fora de `.model.ts` | 15 | 0 |
| Atributos HTML `style="..."` estáticos | Sem contador inicial dedicado | 0 |
| Dependências circulares | Não medidas por ferramenta antes | 0 detectadas |
| Dependências inválidas entre camadas | Não medidas por ferramenta antes | 0 detectadas |
| Violações cobertas pelo checker | 37 violações diretas medidas (11 + 11 + 15); outros limites não tinham medição inicial | 0 em 31 arquivos TypeScript |

Exceções legítimas: `.d.ts`, arquivos gerados e specs/fixtures de teste podem conter interfaces; nenhum arquivo `.d.ts` de aplicação/fixture gerado foi necessário para esta mudança. Três locais do emulador mantêm bindings de estilo computados para colunas, proporção nativa e geometria do recorte; não são estilo estático.

## Evidências de validação

Comandos executados neste ciclo:

- `npm run check:architecture` — passou, zero violações em 31 arquivos TypeScript.
- `npm run test:architecture` — passou, 9/9 testes do checker.
- `npm run format:check` — passou depois da formatação da árvore Angular e scripts do verificador.
- `npm run lint` — passou.
- `npm test -- --watch=false` — passou, 18/18 testes Angular.
- `npm run build` — passou: bundle de produção Angular e `cargo build -p kotobaboy-desktop --release --locked`.
- `npm run rust:fmt` — passou.
- `npm run rust:clippy` — passou com `-D warnings`.
- `npm run rust:test` — passou, 40 testes; 3 testes live ignorados por dependerem de OCR/Ollama locais.
- `.\services\ocr-worker\.venv\Scripts\python.exe -m unittest discover -s services/ocr-worker/tests -v` — passou, 3/3.

Build/test Angular precisou ser repetido fora do sandbox porque o esbuild recebeu `spawn EPERM`. A primeira tentativa Python foi impedida de gravar fixtures em `%TEMP%`; o mesmo comando passou com permissão para criar/remover diretórios temporários. Nenhum teste foi removido ou marcado como aprovado sem execução. Não executei CTest/mGBA, testes live OCR/Ollama, instalação NSIS, revisão visual do desktop nem GitHub Actions remoto nesta atividade; o core mGBA, os crates Rust e o protocolo Python não foram modificados.

## Auditoria estrutural e pendências

- Rust: o workspace possui crates direcionais para contratos, runtime, adapter mGBA/FFI, storage, OCR, NLP e tradução. As chamadas `unsafe` do adapter `emulator-mgba` estão acompanhadas por comentários `SAFETY`; o arquivo `emulator-mgba-sys` limita-se às declarações ABI. Os testes de runtime confirmaram fixtures homebrew, frames, SRAM e save state. `apps/desktop/src-tauri/src/main.rs` ainda tem 1.304 linhas e agrupa comandos de vários domínios; sua decomposição em módulos deve ser uma refatoração própria, preservando nomes IPC.
- Python: `worker.py` tem 78 linhas, valida versão/request/path/tamanho/dimensões e mantém inicialização lazy do modelo no processo isolado; testes de protocolo passaram. A separação atual é suficiente para seu escopo, portanto não houve migração de módulos.
- Angular: `EmulatorPage` tem 949 linhas e `JapaneseLearningPanelComponent` 918; `LibraryPage` 586, `HomePage` 491, `HistoryPage` 410 e `SettingsPage` 340. Extração de assets não reduz a lógica TypeScript. A separação de áudio/controles/captura/análise em unidades com contratos testáveis exige trabalho específico para evitar regressões no emulador e permanece pendente.
- Ainda falta inspeção interativa do aplicativo desktop após extração dos assets. O resultado é **PARCIAL**: as violações objetivas implementadas nesta atividade foram corrigidas e bloqueadas por CI, mas não foi concluída a refatoração comportamental dos módulos grandes nem a revisão visual/manual.

## Arquivos principais

## Atualizacao de pendencias e evidencias (2026-12-02)

- O prompt de analytics do Angular foi desativado explicitamente em `apps/desktop/angular.json` (`cli.analytics: false`). Validacao real de `npm run dev`: Angular compilou e serviu em `http://127.0.0.1:4200/` sem prompt. O aviso inicial do Tauri foi transitorio; o comando Rust iniciou e abriu o executavel assim que o frontend ficou disponivel.
- Refatoracao incremental: `main.rs` caiu de 1.304 para 242 linhas com comandos separados por dominio em `src/commands/`, preservando os nomes IPC. O pipeline Web Audio saiu de `EmulatorPage` para `EmulatorAudioService`; o contrato PCM foi mantido.
- Validacoes apos a refatoracao: checker arquitetural em 32 arquivos TypeScript; testes do checker 9/9; `format:check`, ESLint, Angular 19/19, Rust fmt, Clippy (`-D warnings`), `cargo check -p kotobaboy-desktop --locked` e workspace Rust (40 aprovados, 3 live ignorados). O dev profile compilou e lancou `kotobaboy-desktop.exe`; o processo foi encerrado depois da verificacao.
- Limites desta validacao: `ctest` nao esta no `PATH`, Ollama nao estava em execucao e a fixture/modelo OCR esperado nao estava disponivel; portanto CTest e testes live nao foram repetidos nesta maquina. Evidencias anteriores permanecem historicas e nao sao apresentadas como execucoes atuais.
- Pendencias restantes: inspecao visual e fluxos manuais do desktop; teste audivel e controle fisico; metricas sob gameplay; persistencia SRAM entre saida e reabertura; fluxo visual OCR/correcao/estudo/traducao; execucao remota do GitHub Actions. Nenhum commit ou push foi feito.

## Arquivos principais

- Criados: regras/testes do checker em `apps/desktop/scripts/`, modelos semânticos sob `core/models`, `shared/models`, `features/emulator/models` e `features/history/models`, assets externos de 11 componentes, `docs/architecture/code-organization.md` e `.github/copilot-instructions.md`.
- Movidos/renomeados: `app.ts`, `app.html`, `app.scss` para nomes `.component.*`; `ocr-image.ts` para `ocr-image.util.ts`; PCM utilitário para `features/emulator/utils/pcm-audio.util.ts`.
- Atualizados: AGENTS.md, README, ESLint, `apps/desktop/package.json`, `package.json`, workflow Windows e status de desenvolvimento.
