# KB-UI-01 — Redesign visual, Design System e experiência desktop

- **Classificação:** PARCIAL
- **Data:** 2026-12-02
- **Escopo:** Auditoria visual, criação do Design System SCSS, refatoração feature-based do frontend Angular, redesign do Application Shell e das telas principais (`Início`, `Biblioteca`, `Emulador`, `Histórico de diálogos`, `Vocabulário`, `Configurações`).

## 1. Diagnóstico inicial

A auditoria inicial (capturada em screenshots antes das alterações em prévia web) identificou:
- Interface concentrada em um único arquivo monolítico (`apps/desktop/src/app/pages.ts`, 743 linhas) com estilos e templates inline.
- Estética clara genérica de dashboard administrativo (`#f7f8fa`), com baixo contraste em textos auxiliares (`8px`–`10px`) e ausência de identidade própria de produto desktop de emulação e estudo.
- Contador hardcoded (`0`) no item `Biblioteca` da barra lateral e rota `/library` funcionando apenas como splash estático redirecionando para `/emulator`.
- Tela do emulador limitada a uma coluna central (`max-width: 900px`), sem modos de visualização, sem divisão redimensionável e com painel OCR/tradução/tokens empilhado abaixo dos controles.
- Falhas de acentuação em pt-BR em telas existentes (`Vocabul?rio`, `Historico de dialogos`).

## 2. Decisões técnicas e arquitetura

- **Design System SCSS (`apps/desktop/src/styles/`)**: paleta dark-first com tokens semânticos, tema claro opcional (`data-theme="light"`), densidade compacta opcional, escala de texto japonês (`--kb-jp-scale`) e suporte a `prefers-reduced-motion`.
- **Arquitetura feature-based (`apps/desktop/src/app/`)**:
  - `core/`: modelos tipados (`kotobaboy.models.ts`), `TauriBridgeService`, `AppStateService`, `PreferencesService` e utilitários (`input-mapping.ts`, `pcm-audio.ts`).
  - `shared/ui/`: `KbIconComponent`, `KbBadgeComponent`, `KbEmptyStateComponent`, `KbStatusIndicatorComponent`, `KbSectionHeaderComponent`.
  - `features/`: `home`, `library`, `emulator` (`EmulatorPage` + `JapaneseLearningPanelComponent`), `history`, `vocabulary`, `settings`, com lazy loading em `app.routes.ts`.
- **Preservação de contratos e runtime**: nenhum comando Tauri ou chamada ao core mGBA foi alterado; `ngAfterViewInit` preserva o loop `requestAnimationFrame` para frames RGBA e Web Audio PCM, sem recriar `<canvas>` ao alternar modos ou redimensionar o painel.
- **Isolamento de atalhos**: `EmulatorPage.onKeyDown` ignora teclas quando o foco está em `<input>`, `<textarea>`, `<select>` ou `contentEditable`, evitando interferência ao editar texto japonês ou pesquisar.

## 3. Arquivos criados e alterados

- Criados:
  - `apps/desktop/src/styles/tokens/{_colors,_typography,_spacing,_radius,_shadows,_motion,_z-index}.scss`
  - `apps/desktop/src/styles/foundations/{_reset,_base,_controls}.scss` e `apps/desktop/src/styles/main.scss`
  - `apps/desktop/src/app/core/models/kotobaboy.models.ts`
  - `apps/desktop/src/app/core/services/{tauri-bridge,preferences,app-state}.service.ts`
  - `apps/desktop/src/app/core/utils/{input-mapping,pcm-audio}.ts`
  - `apps/desktop/src/app/shared/ui/{icon/kb-icon,badge/kb-badge,empty-state/kb-empty-state,status-indicator/kb-status-indicator,section-header/kb-section-header}.component.ts`
  - `apps/desktop/src/app/features/home/home.page.ts`
  - `apps/desktop/src/app/features/library/library.page.ts`
  - `apps/desktop/src/app/features/emulator/{emulator.page.ts,emulator.page.html,emulator.page.scss,japanese-learning-panel.component.ts}`
  - `apps/desktop/src/app/features/history/history.page.ts`
  - `apps/desktop/src/app/features/vocabulary/vocabulary.page.ts`
  - `apps/desktop/src/app/features/settings/settings.page.ts`
  - `docs/design/kotobaboy-design-system.md`
- Alterados:
  - `apps/desktop/src/index.html`, `apps/desktop/src/styles.scss`
  - `apps/desktop/src/app/{app.ts,app.html,app.scss,app.routes.ts,app.spec.ts}`
- Removidos:
  - `apps/desktop/src/app/pages.ts`

## 4. Validações executadas

- `npm run lint` (`ng lint`): aprovado sem erros ou avisos.
- `npm test` (`ng test --watch=false`): **18/18 testes aprovados** em `src/app/app.spec.ts` (shell, alternância da sidebar, `PreferencesService`, `JapaneseLearningPanelComponent` com furigana/modo imersão/seleção de tokens, mapeamento de gamepad/teclado, parsing PCM e pré-processamento OCR).
- `npm --prefix apps/desktop run build` (`ng build`): build de produção aprovado; bundle inicial `282.89 kB` (transferência estimada `74.81 kB`) e chunks lazy por feature.
- Inspeção visual em navegador (prévia web via Edge headless) antes e depois em `1280×820`, além de verificações responsivas em `1024×768` e `1920×1080`.

## 5. Limitações e pendências

- **Classificação PARCIAL**: a validação visual e os testes automatizados deste ciclo ocorreram no frontend Angular (prévia web / Vitest jsdom). A execução interativa do aplicativo desktop Tauri completo (`npm run dev` / `npm run package`) com ROM real no mGBA, áudio PCM, OCR Python e Ollama não foi exercitada nesta sessão de redesign visual, permanecendo como validação desktop pendente.
- Próximos comandos recomendados para validação desktop completa:
  ```powershell
  npm run check
  npm run dev
  ```
