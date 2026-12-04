# KB-REF-01 — Auditoria e modularização Angular

**Data:** 2026-12-04
**Resultado:** PARCIAL

## Escopo e baseline

Foram lidos o `AGENTS.md` raiz, `.agents/` (inexistente), os documentos de organização/overview, os cinco ADRs, status, toolchain, pendências atuais e relatórios recentes de arquitetura, emulação, áudio e OCR. Não há `AGENTS.md` adicional sob `apps/` nem instrução de Rust específica por crate. Git estava limpo antes da atividade.

Angular e CLI estão na linha 22.3 (`@angular/core`/CLI `^22.3.0`); TypeScript `~6.0.2`, ESLint 10 e TypeScript strict no app. Antes das edições, a varredura encontrou 191 arquivos TS sob `src/` (146 de produção e 45 de teste). O verificador reportou 190 arquivos em seu próprio escopo.

Baseline executado com `npm run check`: doctor passou; arquitetura passou em 190 arquivos; testes arquiteturais 9/9; Prettier e ESLint passaram; Angular Vitest 177/177; rustfmt, Clippy e `cargo test --workspace --locked` passaram (128 testes Rust; 3 integrações live ignoradas por dependerem do modelo Manga OCR/servidor Ollama local). Esse comando foi executado antes das refatorações.

O inventário tabular está em [KB-REF-01-angular-inventory.csv](KB-REF-01-angular-inventory.csv). Abrange o conjunto Angular da árvore de fontes, com caminho, feature/tipo, linhas, declarações, funções/métodos, constantes, dependências, consumidores aproximados, sinais de efeitos, complexidade indicativa, duplicação e recomendação KEEP/EXTRACT/CONSOLIDATE/REVIEW. Contagens e consumidores derivados de texto são pistas de auditoria, revisadas junto ao código; linhas e marcadores de controle não são pontuação de qualidade.

## Achados e decisões

| Origem | Responsabilidade | Destino | Justificativa | Consumidores | Testes |
|---|---|---|---|---|---|
| `study/utils/study-export.util.ts` e `glossary/utils/glossary-package.util.ts` | Codificação de campos CSV entre aspas | `shared/utils/csv-field.util.ts` | Escape de aspas e aspas externas eram semanticamente iguais. A proteção contra injeção de fórmulas é regra exclusiva do glossário e continua no exportador da feature. | Exportação de cartões; import/export do glossário | Novo teste para vazio, texto japonês, vírgulas, aspas e CRLF; testes dos dois exportadores preservados. |
| `companion-mobile/utils/mobile-study.util.ts` | Cálculo puro do próximo intervalo de revisão | `companion-mobile/utils/mobile-study-scheduling.util.ts` | A política SRS é um cálculo independente e possui nome/domínio próprios. `reviewMobileCard` e merge continuam coordenando o estado e chamam a mesma função extraída. | `reviewMobileCard`, reconstrução/merge de agenda e teste unitário | Caso de regressão existente movido para `mobile-study-scheduling.util.spec.ts`; demais testes de sync/causalidade continuam no módulo original. |
| `app/ocr-image.util.ts` (baseline) | Opções e pré-processamento de imagem OCR | Movido para `features/ocr-processing/` com `public-api.ts` | A feature tornou explícita a capacidade compartilhada por Emulator e OCR Lab sem transformá-la em utilitário genérico `shared`. Ver atualização final abaixo. | Emulator e OCR Lab | Testes de imagem foram movidos junto ao domínio. |
| `features/emulator/emulator.page.ts` (2.331 linhas), `features/reading-sources/reading-sources.page.ts` (1.040), `features/companion-mobile/utils/mobile-study.util.ts` (836 antes da extração) | Orquestração de interações/estados de domínio | REVIEW; sem divisão automática | Inventário mostrou várias áreas e ciclos de estado. A página de emulador já delega áudio, gravação, OCR, input e screenshots a colaboradores; leitura possui leitores por formato e serviço; mobile study mistura pacote, sync e agenda. Extração adicional deve ser feita por slices funcionais com testes e avaliação de visibilidade, não por contagem de linhas. | Vários consumidores da feature | Cobertura existente preservada; a agenda ganhou módulo/teste específico. |
| Serviços Tauri e modelos | IPC, contratos, estado, persistência e DTOs | KEEP | A revisão de imports e do verificador não indicou motivo concreto para wrapper global ou consolidação. Contratos semelhantes permanecem separados por domínio. | Conforme feature e `TauriBridgeService` | Arquitetura valida interfaces `.model.ts`, limites e ciclos. |

Não foram identificados mappers/validators independentes cuja extração reduzisse duplicação sem esconder regras de cada domínio. Exportadores mobile de vocabulário/histórico e pacote de estudo têm envelopes e políticas de privacidade semelhantes, mas seus esquemas e validações são diferentes; foram mantidos. CSV do glossário protege células iniciadas com `=`, `+`, `-`, `@` e apóstrofo; esse comportamento não foi diluído em util genérico.

## Mudanças e métricas

- Adicionados `shared/utils/csv-field.util.ts` e teste, consumidos por dois domínios.
- Extraído `nextMobileSchedule` e criado teste adjacente; removido do utilitário de sync/armazenamento. O algoritmo, unidades, limites, timestamps e serialização não mudaram.
- Nenhuma chamada Tauri, contrato IPC, modelo persistido, estado Angular, UI, HTML ou SCSS foi alterado.
- O inventário inicial contou 191 TS; a árvore final tem 195 sob `src/` (148 produção, 47 testes), incluindo quatro arquivos novos (dois módulos e dois testes). O verificador Angular considera 194 arquivos no seu escopo.
- As regras de extração/reutilização foram acrescentadas a `AGENTS.md` e `docs/architecture/code-organization.md`, incluindo reutilização local/feature/shared, limites de serviço, mappers/validators e a ressalva de tamanho.

## Evidências e pendências

Validação final `npm run check`: PASS. Doctor passou; arquitetura 194 arquivos; testes de arquitetura 9/9; Prettier e ESLint passaram; Angular 179/179; rustfmt, Clippy e testes workspace passaram (128; 3 integrações live opcionais ignoradas). `npm run build`: PASS para Angular production e `cargo build -p kotobaboy-desktop --release --locked`. O build manteve o aviso SCSS existente do emulador (11,63 KiB/8 KiB). Playwright não está configurado no frontend atual. Testes não são tratados como prova de integração física.

Pendências do baseline, resolvidas na atualização abaixo: API OCR de feature, divisão do utilitário companion e localização dos testes de imagem. Permanecem revisão semântica de slices em Emulator/Reading Sources e QA visual/desktop manual.

## Atualização após modularização adicional

As pendências de OCR e do utilitário companion foram tratadas com fronteiras explícitas. `app/ocr-image.util.ts` foi movido para `features/ocr-processing/utils/ocr-image.util.ts`; a feature expõe `public-api.ts`, consumida por Emulator e OCR Lab. O teste de imagem também acompanha o domínio OCR. `shared` continua sem regra de processamento de imagem específica.

`companion-mobile/utils/mobile-study.util.ts` foi dividido por responsabilidade entre `mobile-study-validation.util.ts`, `mobile-study-package.util.ts`, `mobile-study-merge.util.ts`, `mobile-study-scheduling.util.ts` e `mobile-study.constant.ts`; o módulo original mantém operações de estado/serialização. A extração preservou o formato persistido e os fluxos de sync. A agenda SRS possui teste próprio.

Em Reading Sources, a restauração da edição de imagens e o OCR inicial da primeira página eram repetidos no fluxo PNG e no fluxo PDF/CBZ. Foram consolidados nos métodos locais `restoreImageEdition` e `recognizeInitialImagePage`: a geração da fonte, revogação de URLs, cancelamento e estados continuam sob controle do componente. O teste de integração existente que importa duas páginas e restaura índice, direção, zoom e OCR cobre esse fluxo.

| Origem | Responsabilidade | Destino | Justificativa | Consumidores | Testes |
|---|---|---|---|---|---|
| `app/ocr-image.util.ts` e testes em `app.spec.ts` | Pré-processamento de imagem para OCR | `features/ocr-processing/` e API pública da feature | Emulator e OCR Lab consomem a mesma capacidade; API explícita elimina import cruzado privado e mantém o domínio fora de `shared`. | `emulator.page.ts`, `ocr-lab.page.ts` | Testes de imagem movidos/preservados; Angular 179/179. |
| `companion-mobile/utils/mobile-study.util.ts` | Validação, pacote, merge, política SRS e constantes de sync | Módulos semânticos na mesma feature | Separa regras puras e específicas sem criar serviços ou alterar o storage contract. | Página mobile, storage service e testes da feature | Testes de serialização/sync/SRS; Angular 179/179. |
| `reading-sources.page.ts` | Preparação de edição paginada e reconhecimento da primeira página, duplicados entre PNG e PDF/CBZ | `restoreImageEdition` e `recognizeInitialImagePage`, privados no componente | A lógica coordena signals, geração, posição persistida e OCR assíncrono; manter local preserva ownership dos efeitos e remove a duplicação sem service genérico. | Importação PNG, PDF e CBZ | `reading-sources.page.spec.ts`: restauração de página/direção/zoom e reconhecimento; Angular 179/179. |

Inventário final: 201 arquivos TypeScript sob `src/` (153 produção, 48 testes); o verificador arquitetural analisa 200 arquivos. O CSV foi regenerado após as movimentações e inclui os arquivos adicionados, consumidores aproximados e classificação por arquivo. Baseline: 191 arquivos (146 produção, 45 testes). A diferença decorre dos novos módulos e testes sem remoção de cobertura. `npm run check` passou integralmente: doctor, arquitetura (200 arquivos), testes arquiteturais 9/9, Prettier, ESLint, Angular 179/179, Rustfmt, Clippy e Rust workspace. `npm run build` passou Angular production e Cargo desktop release locked. O build mantém o aviso SCSS existente em `emulator.page.scss` (11,63 KiB / 8 KiB). Integração visual/física do desktop não foi exercitada.

`EmulatorPage` (2.331 linhas no baseline) fica KEEP apos revisao de eventos teclado/gamepad, canvas, estado da sessao, overlay, OCR, atalhos e colaboradores: audio, gravacao, perfis de input, screenshots, overlay e TTS ja possuem fronteiras proprias; nao foi encontrada transformacao duplicada que justifique nova extracao. Reading Sources tambem fica KEEP como coordenador de formatos, selecao por regiao, OCR, analise, TTS e traducao; leitores e processamento estao delegados, e a restauracao/OCR inicial repetidos foram consolidados. Novos componentes filhos ampliariam bindings/interfaces sem beneficio funcional comprovado. QA visual manual continua pendente: Computer Use indisponivel e a janela release iniciou minimizada; a captura local nao trouxe a aplicacao para foreground, entao foi encerrada sem avaliar conteudo visual.
