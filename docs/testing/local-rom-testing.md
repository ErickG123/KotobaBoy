# Testes E2E Opt-in com ROM Local (Desktop Real)

## Objetivo e política de segurança

Os testes em `apps/desktop/e2e/desktop/local-rom/` validam gameplay real, framebuffer `240×160`, controles, áudio PCM/CPAL, save states, leitura somente leitura de memória (`WRAM`/`IWRAM`/`VRAM`/`OAM`), pipeline linguístico e benchmark usando uma ROM fornecida localmente pelo desenvolvedor (`firered.gba` ou `KOTOBABOY_LOCAL_ROM_PATH`).

- **Execução explicitamente opt-in**: só executam quando `KOTOBABOY_ENABLE_LOCAL_ROM_TESTS=1`. O CI público e `npm run test:e2e:desktop` sem a flag ignoram a suíte com `SKIPPED`.
- **Isolamento total**: `local-rom.fixture.ts` copia a ROM para um diretório temporário (`copyRomToIsolatedDir`) e isola `KOTOBABOY_APP_DATA_DIR`, `KOTOBABOY_APP_CACHE_DIR` e `WEBVIEW2_USER_DATA_FOLDER`. A ROM original e sua pasta nunca recebem `.sav`, saves ou caches.
- **Não redistribuição**: `.gitignore` bloqueia `*.gba`, `*.gb`, `*.gbc`, `*.sav`, `*.state`, `playwright-report/` e `test-results/`.

## Comandos

```powershell
# Suíte completa opt-in
npm run test:e2e:local-rom

# Por domínio
npm run test:e2e:local-rom:gameplay
npm run test:e2e:local-rom:audio
npm run test:e2e:local-rom:ocr
npm run test:e2e:local-rom:learning
npm run test:e2e:local-rom:performance

# Via QA Runner
.\scripts\qa.ps1 -Suite LocalRom
.\scripts\qa.ps1 -Suite LocalRomPerformance
```
