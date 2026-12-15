# Matriz de Cobertura E2E e Nativa

| Feature | E2E Web (`e2e/web`) | E2E Desktop (`e2e/desktop`) | Unitário / Nativo | Status |
|---|---|---|---|---|
| Shell e fallback browser (`/companion-mobile`) | `smoke/app-smoke.spec.ts` | `smoke/desktop-smoke.spec.ts` | `app.component.spec.ts` | IMPLEMENTED |
| Navegação (23 rotas da sidebar + sessão ativa) | `navigation/navigation.spec.ts` | `integration/desktop-runtime.spec.ts` | `app.routes.ts` | IMPLEMENTED |
| Biblioteca (vazia, filtros, busca, import, erro) | `library/library.spec.ts` | — (depende de diálogo nativo OS) | `commands/library` | IMPLEMENTED |
| Emulador (GB 160×144, GBA 240×160, pausa, step, reset, speed, save state) | `emulator/emulator-session.spec.ts` | `integration/desktop-runtime.spec.ts` (`emulator_status`) | `crates/emulator-runtime`, `mgba-ffi` | IMPLEMENTED |
| Áudio (mute, volume, IPC) | `emulator/emulator-session.spec.ts` | `integration/desktop-runtime.spec.ts` | `crates/audio-output` | PARTIAL (audibilidade manual) |
| OCR e concorrência (lento, responsivo, troca de ROM, cancelamento, falha) | `ocr/ocr-concurrency.spec.ts` | — (requer modelo Manga OCR local) | `crates/ocr-runtime`, `services/ocr-worker` | IMPLEMENTED |
| Aprendizado (vocabulário, gramática, estudo, companion, dev studio, backups, settings) | `learning/learning-flows.spec.ts` | `integration/desktop-runtime.spec.ts` | `*.spec.ts`, `crates/kotobaboy-storage` | IMPLEMENTED |
| Responsividade (1024×768 a 2560×1440) | `responsive/responsive.spec.ts` | — | — | IMPLEMENTED |
| Acessibilidade automatizada (`@axe-core/playwright`) | `accessibility/a11y.spec.ts` | — | — | IMPLEMENTED (`critical: 0`; achados `serious` registrados) |
| Regressão visual (`toHaveScreenshot`) | `visual/visual-regression.spec.ts` | — | — | IMPLEMENTED |
