# Organização de código

Esta página complementa as regras essenciais de [AGENTS.md](../../AGENTS.md). O verificador executável e o ESLint no frontend são a fonte automatizada de conformidade.

## Frontend Angular

O frontend fica em `apps/desktop/src/app` e é organizado por domínios. `core/` contém estado/serviços transversais e infraestrutura; `shared/` contém modelos públicos genéricos e controles que não pertencem a uma feature; `features/` contém páginas, componentes, modelos e utilitários específicos. A raiz de `app/` compõe navegação e shell. Não crie diretórios para features vazias.

Páginas roteáveis usam `*.page.ts`, `*.page.html` e `*.page.scss`. Componentes reutilizáveis usam `*.component.ts`, `*.component.html` e, quando necessário, `*.component.scss`. Cada classe Angular visual deve apontar para template externo. Estilos próprios ficam em SCSS; componentes sem estilos próprios não precisam de folha vazia. Atributos HTML de estilo estáticos são proibidos. Bindings computados como `[style.aspect-ratio]` permanecem aceitáveis para geometria calculada do emulador e seleção de recorte.

Templates devem apresentar dados e encaminhar interações. Transformações derivadas simples podem usar pipes/computed signals; regras de domínio e comunicação nativa ficam fora do HTML. Preserve semântica, navegação por teclado, rótulos acessíveis, strings pt-BR e texto japonês.

### Modelos e contratos

Interfaces e contratos pertencentes ao app ficam em arquivos semânticos `.model.ts`. Agrupe tipos fortemente relacionados no mesmo arquivo quando isso mantiver um domínio coeso. Modelos compartilhados são apropriados apenas quando há consumidores independentes em mais de uma feature; mantenha modelos exclusivos junto à feature. Não crie agregadores genéricos (`models.ts`, `interfaces.ts`, `common.ts`) nem um arquivo por tipo sem necessidade.

As únicas exceções do verificador para interfaces são arquivos `.d.ts`, diretórios marcados como gerados e arquivos de teste (`.spec.ts`/`.test.ts`). Tipos utilitários não pertencentes a um contrato podem continuar locais à função. Imports de modelos devem usar `import type` quando aplicável.

### Funções, utilitários e serviços

Mantenha uma função pequena e de uso único privada no arquivo quando ela só esclarecer a implementação local. Extraia uma operação pura quando houver consumidores independentes, regras relevantes que mereçam teste isolado ou uma responsabilidade semântica própria. O tamanho do arquivo ajuda a localizar pontos de investigação, mas nunca determina sozinho uma divisão.

O nível de reutilização acompanha os consumidores: local ao arquivo para helpers locais; dentro de `features/<domínio>` para regras da feature; em `shared` somente para comportamento genérico realmente usado por domínios diferentes. Código específico de emulação, OCR, leitura ou estudo permanece próximo do domínio mesmo quando há mais de um consumidor. Não use `utils.ts`, `helpers.ts` ou agregadores genéricos.

Use `.util.ts` para funções puras, `.mapper.ts` para conversões não triviais, `.validator.ts` para regras de validação, `.factory.ts` para inicialização com defaults/invariantes e `.adapter.ts` para integrar contratos externos. Não crie arquivo por função quando operações do mesmo domínio formarem módulo coeso. `shared` não depende de Angular `core` ou `features`.

Serviços ficam com DI, estado compartilhado e lifecycle, IPC, persistência, APIs e recursos externos. Divida um serviço somente quando existirem responsabilidades independentes e uma fronteira sem ciclos; componentes continuam coordenando apresentação e interação, sem absorver regras de domínio ou contratos de infraestrutura. Stores e facades são opcionais e precisam de consumidores e responsabilidade claros.

Ao extrair ou consolidar função, preserve contratos e semântica assíncrona, concorrência, cancelamento e lifecycle. Teste a operação no módulo de destino com entradas normais, limites e inválidas relevantes, incluindo Unicode/imutabilidade quando fizer parte do contrato. Mantenha os testes de integração e de consumidor existentes.

### Limites de dependência

| Origem | Pode depender de | Não pode depender de |
|---|---|---|
| `app/` (composição) | `core`, `shared`, `features`, `layout` quando existir | — |
| `features/` | `core`, `shared`, módulos locais da própria feature | detalhes privados de outra feature |
| `core/` | `shared` genérico e infraestrutura | `features/` |
| `shared/` | bibliotecas externas e módulos locais genéricos | `core/`, `features/` |

Integrações entre features passam pelo ponto de composição do app ou por contrato público documentado. Imports entre features podem apontar para `public-api.ts` ou para um diretório `public/`; imports diretos de implementação continuam proibidos. O Study reutiliza o `JapaneseTtsService` por `features/emulator/public-api.ts` para manter uma única seleção de vozes japonesas locais e preferência de volume. Evite ciclos e barrels que escondam dependências. O verificador percorre imports estáticos, reexports e `import()` relativos dentro da árvore Angular.

## Tauri e Rust

`TauriBridgeService` isola a importação do pacote Tauri para o Angular. Componentes não importam APIs nativas diretamente. Contratos IPC devem permanecer tipados, erros precisam ser traduzidos para estados visíveis e listeners precisam ser liberados.

O Rust está em um Cargo workspace. `emulator-contracts` define contratos, `emulator-runtime` possui a sessão/thread limitada, `emulator-mgba` é o adapter seguro e `emulator-mgba-sys` declara a fronteira C ABI/build. O core mGBA e seu shim não devem ser acessados diretamente por outras camadas. `unsafe` fica confinado ao adapter que garante ponteiros/lifetimes/threading. Crates de storage, OCR, NLP e tradução preservam fronteiras próprias.

Os comandos Tauri são pontos de entrada, não locais para lógica extensa de domínio. Em mudanças que afetem persistência, tradução, OCR ou emulação, prefira delegar ao crate/serviço dono da responsabilidade e mantenha a API IPC estável.

### Módulos e APIs Rust

Agrupe structs, enums, traits e implementações pela responsabilidade e pelos invariantes compartilhados. Tipos fortemente relacionados podem permanecer juntos; não crie um arquivo para cada struct e não reúna domínios diferentes em `structs.rs`, `enums.rs` ou um `common.rs` global. O tamanho do arquivo é um indicador para investigação, não um critério isolado de divisão.

Mantenha funções e tipos privados por padrão. Use `pub(super)`/`pub(crate)` para colaboração interna e `pub` somente para consumidores externos reais ou contratos deliberados. Reexports em `lib.rs` devem preservar uma API útil e estável, sem exportar indiscriminadamente detalhes internos. Tipos similares em campos não são automaticamente o mesmo contrato; diferencie domínio, persistência, IPC e infraestrutura.

Compartilhamento deve seguir o domínio: privado no módulo quando houver um consumidor, módulo interno quando houver consumidores no crate, crate de contratos quando houver fronteira entre crates, e infraestrutura transversal somente quando independente de domínio. Não crie crate `common` para reunir itens sem relação. Traits precisam representar uma fronteira ou comportamento real; não introduza abstrações especulativas.

Extraia módulos para responsabilidades coesas, como migrations, protocolo de worker ou saída de áudio. Preserve encapsulamento, ownership, lifetimes, transações, formato Serde, ordem de criação/destruição e afinidade de threads; não adicione `clone`, `Arc<Mutex<_>>` ou visibilidade pública apenas para facilitar a reorganização. Mantenha código `unsafe` restrito às fronteiras FFI documentadas e não faça I/O, locks bloqueantes, alocações repetidas ou logging no callback de áudio.

Erros tipados permanecem nas fronteiras de domínio/contrato. Funções auxiliares puras ficam em módulos semânticos e não viram serviços ou traits sem motivo técnico. Testes de regressão e de integração devem acompanhar a responsabilidade extraída; preservar comportamento inclui contratos IPC, esquema e migrations existentes.

## Runtime de emulação, áudio e OCR

O loop do `emulator-runtime` é dono do core mGBA e do frame pacing. Nele são permitidos apenas comandos do core, cópia do frame e leitura/encaminhamento limitado do PCM. Não execute OCR, NLP, tradução, persistência ou I/O nesse caminho. Workers auxiliares recebem snapshots próprios, nunca ponteiros emprestados do framebuffer, e não mantêm locks do core durante processamento.

O mGBA deve iniciar com volume de origem não silencioso. Volume e mute de usuário são controles da saída. A geração de PCM pelo core e sua reprodução no dispositivo são evidências diferentes; validar a primeira não permite afirmar que a segunda está funcionando. O callback nativo CPAL consome um ring buffer SPSC limitado e não deve bloquear, alocar repetidamente nem acessar IPC, storage ou OCR. A desconexão física e a audibilidade continuam exigindo validação no desktop.

`recognize_crop` é um comando Tauri assíncrono: reserva o slot single-flight antes de agendar trabalho bloqueante, copia o payload IPC e envia escrita/inferência ao worker OCR sem ocupar a thread principal do Tauri. O runtime mantém um único processo Python e serializa inferências; a interface mantém estado de carregamento localizado. Resultados só podem atualizar a tela enquanto a geração da sessão e o hash da ROM de origem continuarem ativos; reabertura da mesma ROM, reset e load state também invalidam resultados pendentes. A retomada automática não deve sobrescrever pausa manual. Cancelamento, timeout e falha devem liberar o worker ou permitir reinício controlado.

O runtime mantém contadores locais de frames PCM produzidos, frames entregues pelos callbacks CPAL, descartes, underruns, amostras não silenciosas e ocupação/capacidade da fila, além do dispositivo/configuração reportados pelo backend. Esses valores descrevem o caminho de software até o dispositivo; não provam reprodução audível. A telemetria é consultável na área de diagnóstico enquanto Configurações está aberta e não grava ROM, áudio ou texto de estudo.

## Python OCR

`services/ocr-worker/worker.py` implementa o protocolo de processo isolado e `tests/` mantém seus testes de contrato. Dependências são declaradas e lockadas no diretório do serviço; modelos/caches permanecem locais e fora do pacote do frontend. Não envie frames, ROMs ou saves a serviços externos.

## Estilos e arquivos

Tokens SCSS em `apps/desktop/src/styles/tokens/`, fundamentos em `styles/foundations/` e composição global em `styles/main.scss`/`styles.scss`. Folhas de componentes são encapsuladas pelo Angular. Reutilize tokens existentes; evite valores globais arbitrários, `!important`, especificidade alta, aninhamento profundo e media queries duplicadas. Não redesenhe o produto durante refatorações arquiteturais.

Use kebab-case e o sufixo conforme a responsabilidade (`.component`, `.page`, `.model`, `.service`, `.util`, `.routes`, `.spec` etc.). Mantenha seletores e classes no padrão `kb-` para shared e `app-` para páginas/shell já existentes. Organize imports por dependência e não crie barrels sem uma API pública concreta.

## Validação executável

Na raiz do workspace:

```powershell
npm run check:architecture
npm run test:architecture
npm run lint
npm test -- --watch=false
```

`check:architecture` usa TypeScript Compiler API para detectar template/estilo inline, interfaces fora de `.model.ts`, import Tauri em componentes, dependências proibidas e ciclos; também usa o parser oficial Angular para proibir atributo `style` estático e reportar erro de parse de template. As exceções para estilos computados ficam visíveis no próprio template e não são silenciadas pelo lint.

`test:architecture` valida casos positivos/negativos do verificador: templates e estilos inline, interfaces fora e dentro de modelos, namespace, `.d.ts` e fixture de teste, import nativo direto, limite entre camadas, ciclos, estilo inline estático e bindings de estilo dinâmicos. `lint` aplica as configurações Angular ESLint instaladas, incluindo limite zero para declarações inline em decorators e regras de acessibilidade dos templates.

O workflow `.github/workflows/windows.yml` executa as verificações arquiteturais antes do lint, testes e build. Não marque uma validação como aprovada se o comando não tiver sido executado.
