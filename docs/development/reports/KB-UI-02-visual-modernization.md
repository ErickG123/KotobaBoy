# Relatório KB-UI-02 — Design System V2 e Modernização Visual

Data: 2026-12-15

## 1. Diagnóstico inicial

- Sidebar extensa sem grupos recolhíveis e com ícones repetidos (`book`, `sliders`, `history`) em funcionalidades distintas.
- Cards da biblioteca exibiam o mesmo glifo genérico (`言葉`) para GB/GBC/GBA e expunham SHA-256 e tamanho em KiB diretamente no corpo de todos os cards.
- Tokens de superfície e variantes secundárias de botão precisavam de maior profundidade visual sem perder contraste WCAG 2.2 AA.

## 2. Alterações implementadas

- **Tokens e controles (`UI-V2-01`)**:
  - [\_colors.scss](../../../apps/desktop/src/styles/tokens/_colors.scss): paleta V2 (`#0c1014`, `#131920`, `#1a222b`, `#222c36`, `#26313c`, `#3a4754`, `#f0f3f6`, `#aab5c2`), preservando `#8c98a6` para `--kb-text-muted`.
  - [\_motion.scss](../../../apps/desktop/src/styles/tokens/_motion.scss): suporte explícito a `@media (prefers-reduced-motion: reduce)`.
  - [\_controls.scss](../../../apps/desktop/src/styles/foundations/_controls.scss): adicionadas variantes `.kb-btn-secondary` e `.kb-btn-outline`.
- **Application Shell V2 (`UI-V2-02`)**:
  - [kb-icon.component.ts](../../../apps/desktop/src/app/shared/ui/icon/kb-icon.component.ts) e [kb-icon.component.html](../../../apps/desktop/src/app/shared/ui/icon/kb-icon.component.html): novos ícones semânticos (`chevron-down`, `compass`, `layers`, `cpu`, `bar-chart`, `pen-tool`, `map`, `message-square`, `archive`).
  - [app.model.ts](../../../apps/desktop/src/app/app.model.ts), [app.component.ts](../../../apps/desktop/src/app/app.component.ts), [app.component.html](../../../apps/desktop/src/app/app.component.html), [app.component.scss](../../../apps/desktop/src/app/app.component.scss): sidebar em 5 grupos recolhíveis persistidos (`Jogar`, `Aprender`, `Laboratórios`, `Explorar`, `Sistema`) e breadcrumbs no header (`KotobaBoy / <Grupo> / <Página>`).
- **Biblioteca V2 (`UI-V2-03`)**:
  - [library.page.ts](../../../apps/desktop/src/app/features/library/library.page.ts), [library.page.html](../../../apps/desktop/src/app/features/library/library.page.html), [library.page.scss](../../../apps/desktop/src/app/features/library/library.page.scss): cartuchos SVG distintos para GB/GBC/GBA, toolbar unificada com contagem, estado vazio com plataformas suportadas e metadados técnicos (`SHA-256`/tamanho) sob `Detalhes`.
- **Testes E2E atualizados**:
  - [navigation.spec.ts](../../../apps/desktop/e2e/web/navigation/navigation.spec.ts): teste de recolhimento/expansão e persistência dos grupos da sidebar V2.
  - [library.spec.ts](../../../apps/desktop/e2e/web/library/library.spec.ts): teste do botão `Detalhes` nos Game Cards V2.
  - Baselines visuais atualizados e evidências comparativas salvas em `artifacts/ui-v2/before/` e `artifacts/ui-v2/after/`.

## 3. Resultados e pendências

- Resultados das suítes `Security`, `Vitest`, `Web` (incluindo `@accessibility` e `@responsive`) e `Desktop` registrados na execução final da sessão.
- Revisão visual humana final (comparação antes/depois em DPI `100%`/`125%`/`150%`/`200%` no Windows) permanece registrada como pendência de QA manual.
- Status: **CONCLUÍDO** (para a entrega técnica de Design System V2, Shell V2, Biblioteca V2 e suítes automatizadas).
