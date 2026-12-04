# KB-HOTFIX-01 — toolchain, CI and replacement Windows machine

- Status: **PARCIAL**.
- Date: 2026-12-02.
- Scope: resolve the observed Chocolatey version conflict, restore user-level dependencies possible without administrative elevation, and validate the replacement machine. No commit or push was made.

## Diagnosis

The workflow ran `choco install ... --version=3.27.4/1.11.1` unconditionally. Chocolatey correctly refused to downgrade runner packages already at CMake 4.5.0 and Ninja 1.13.2. The failure was the installation policy, not a dependency resolution failure. Adding `--force` or `--allow-downgrade` would retain the structural flaw.

The exact CMake 3.27.4 pin was a reproducibility choice, not the minimum: `native/mgba-shim/CMakeLists.txt` requires CMake 3.25; the pinned upstream mGBA commit `26b7884bc25a5933960f3cdcd98bac1ae14d42e2` has `cmake_minimum_required(VERSION 3.1)`. [CMake 4 removed policy compatibility below 3.5](https://cmake.org/cmake/help/v4.0/command/cmake_minimum_required.html), so CMake 4.x is excluded until upstream compatibility is validated. The selected CMake range is `>=3.25,<4.0`; 3.27.4 remains the isolated preferred version. Ninja 1.11.1 is retained as the previously approved floor; newer versions, including the runner's reported 1.13.2, are accepted by the resolver.

The replacement machine is Windows x64, PowerShell 5.1, not elevated, with 139+ GiB free. Git, Node, Rust, Windows SDK and WebView2 are present; Visual Studio C++ is absent. Node 24.16.0 and npm 11.13.0 initially differed from the project's 24.18.0/11.5.2 pins. Python 3.14 was initially selected by the launcher; Python 3.12.10 was subsequently installed per-user. The previous report's installed-MSVC evidence described another machine and did not apply here.

## Changes

- Added `config/toolchain.json` as the CMake/Ninja compatibility source, including official release URLs and pinned SHA-256 values.
- Added `scripts/resolve-toolchain.ps1`: checks every PATH candidate and local isolated versions, reuses compatible tools, and downloads/verifies/extracts the preferred version under ignored `.tools/` only when needed. It appends paths to `$GITHUB_PATH` in Actions and does not change global PATH. A corrupt partial archive is discarded and downloaded again.
- Updated `scripts/doctor.ps1` to perform read-only compatibility resolution, report actual paths and version ranges, validate optional Python 3.12 x64 and fail for missing required dependencies.
- Updated `scripts/build-mgba.ps1` to resolve CMake/Ninja itself and report a missing MSVC installation directly.
- Removed Chocolatey CMake/Ninja installs from `.github/workflows/windows.yml`. The same resolver is used locally and in CI. Added runner diagnostics before/after setup, pinned npm 11.5.2 for `npm ci`, Pester compatibility tests, and the toolchain manifest in the native cache key. Existing Windows runner, action SHA pins, checks and package smoke remain.
- Added `scripts/common/toolchain.psm1` with compatibility selection and verified-archive handling; 12 Pester cases cover missing/minimum/exact versions, multiple executables, compatible/incompatible newer releases, interrupted downloads, bad checksums and the 4.5.0/1.13.2 regression scenario.
- Updated `scripts/bootstrap-windows.ps1` to provision Python 3.12 per-user, select the proper VS product via `vswhere`, and open the existing instance's Modify UI without the unsupported `--wait` argument. Added `scripts/restore-windows.ps1` to restore npm/Cargo/mGBA/language/OCR assets; lock markers skip redundant `npm ci`, active Node dev tasks block a needed reinstall, Cargo uses its cache, and an existing language DB is verified rather than overwritten.
- Corrected the frontend lock using npm 11.5.2; updated the toolchain documentation, README onboarding and phase status.

## Machine inventory

| Tool | Before | Result here | Origin/path | Required | Status |
|---|---|---|---|---|---|
| Windows/architecture | Unknown | Windows 10.0.26200 / x64 | OS | Yes | OK |
| PowerShell | — | 5.1.26100.9818 | Windows PowerShell | Yes | OK |
| Git | — | 2.54.0.windows.1 | `C:\Program Files\Git\cmd\git.exe` | Yes | OK |
| Node.js | 24.16.0 | 24.18.0 | `.tools/node/24.18.0/.../node.exe`, official archive SHA-256 verified | Yes, exact `.nvmrc` pin | OK; isolated |
| npm | 11.13.0 | 11.5.2 | user npm prefix | Yes | OK |
| Rust/Cargo | Missing pinned toolchain at first check | rustc 1.98.1 / cargo 1.98.1, MSVC target, rustfmt/clippy | rustup, user profile | Yes | OK |
| CMake | Missing on PATH | 3.27.4 | `.tools/cmake/3.27.4/.../bin/cmake.exe` | Yes | OK; isolated |
| Ninja | Missing on PATH | 1.11.1 | `.tools/ninja/1.11.1/ninja.exe` | Yes | OK; isolated |
| Python | Python 3.14 selected | Python 3.12.10 x64 also installed | Python.org installer via winget user scope | OCR optional; scripts use Python | OK for interpreter |
| MSVC Build Tools | Missing at initial inventory | 17.14.45 / MSVC 14.44.35207 | `C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools`; `cl.exe`, `link.exe`, `lib.exe`, `rc.exe` in Hostx64\x64; SDK 10.0.26100.0 | Yes | OK; found by `vswhere` |
| Windows SDK | 10.0.26100 | 10.0.26100 | Windows Kits | Yes | OK |
| WebView2 | Not reported | 158.0.4370.45 | EdgeUpdate registry | Desktop | OK |
| Japanese datasets | Missing from fresh checkout | release 3.6.2+20261201004531 | ignored `data/language/` and user AppData SQLite | App feature | OK |
| OCR environment/model | Missing | Python lock installed; Manga OCR 0.1.16, PyTorch 2.15.0+cpu; pinned model revision | `services/ocr-worker/.venv`; ignored `data/models/manga-ocr-base`; SHA-256 verified | Implemented, optional setup | OK; CPU inference |

## Evidence collected

- Toolchain policy tests: Pester **12 passed, 0 failed**, including CMake 4.5.0/Ninja 1.13.2 and download/checksum regression cases; resolver used isolated CMake 3.27.4, Ninja 1.11.1 and Node 24.18.0 with SHA-256 validation. `npm ci` used npm 11.5.2, restored 547 packages and reported 0 vulnerabilities.
- `scripts/doctor.ps1`: exit 0, zero required failures. It resolved Git 2.54.0, Rust/Cargo 1.98.1 MSVC, Node 24.18.0, npm 11.5.2, CMake 3.27.4, Ninja 1.11.1, Python 3.12 x64, Visual Studio Build Tools 17.14.45/MSVC 14.44.35207, Windows SDK 10.0.26100.0 and WebView2 158.0.4370.45.
- `scripts/build-mgba.ps1 -Configuration Release`: compiled pinned mGBA commit `26b7884bc25a5933960f3cdcd98bac1ae14d42e2`, static core and shim using CMake/Ninja/MSVC; CTest **1/1 passed**. No source patch was needed.
- Rust formatting, `cargo clippy --workspace --all-targets --locked -- -D warnings` and `cargo build --workspace --locked` passed. `cargo test --workspace --locked`: **40 passed, 3 ignored** (two live Ollama tests and one OCR live-cancellation test omitted by default). The separately enabled live OCR cancellation test passed **1/1** using the actual CPU model. Five real mGBA tests exercised core lifecycle, GB/GBA homebrew loading and frames, cartridge RAM restore/snapshot, and deterministic save-state round-trip.
- Frontend: final `npm run check` passed end-to-end; Angular lint passed, frontend tests passed **18/18**, and Rust format/Clippy/workspace tests passed. Angular production build passed.
- OCR: `scripts/setup-ocr.ps1` installed the locked CPU environment; `pip check` passed. `scripts/fetch-ocr-model.ps1` verified revision `aa6573bd10b0d446cbf622e29c3e084914df9741`, size 444,135,475 and SHA-256 `c63e0bb5b3ff798c5991de18a8e0956c7ee6d1563aca6729029815eda6f5c2eb`. Disabling the optional Xet transport was required for this network. Real inference on the generated Japanese fixture returned exact `君はどこへ行くの？`. Worker protocol tests passed **3/3**, benchmark-data test **1/1**, and `scripts/doctor-ocr.ps1` passed. Transformers used its Pillow fallback because optional torchvision is absent.
- Japanese data restore/import verified release 3.6.2+20261201004531: **219,330 words and 13,108 kanji** in the user-local SQLite database.
- `npm run package` passed. It generated a 1,110-package inventory, 21 SPDX license texts and the source archive for the pinned mGBA revision; Tauri Release and NSIS x64 package succeeded at **26.64 MiB**.
- `scripts/restore-windows.ps1` passed twice. On the second run it explicitly skipped `npm ci`, reused the pinned mGBA source and OCR model, verified language SQLite without importing over it, and reran native CTest **1/1**. `scripts/bootstrap-windows.ps1 -Install -WhatIf` completed with Doctor reporting zero required failures and proposed no installation/restoration actions.
- A Node `ng serve --configuration debug` process was active when the first `npm ci` ran; after the lock-based reinstall it was no longer present. Source changes were preserved. Restart that dev session with the command previously used if it is still needed.
- Installed the NSIS output into ignored `target/release/smoke-install-kb-hotfix-01` (installer exit 0). The installed process remained responsive and spawned Edge WebView2; SQLite initialized at schema v5 with `dialogs.session_id` and `translations.context`. The app and its WebView child were stopped after verification. The Computer Use helper failed twice, including after reset, with `native pipe is unavailable`, so no screenshot or visual UI review is claimed.
- The workflow YAML/toolchain JSON parsed, changed PowerShell scripts passed AST parsing, and `git diff --check` passed. The CI-only smoke script correctly refuses local execution; a separate local install/startup/schema check was completed. GitHub Actions has **not** run remotely; no commit or push was made.

## Remaining blockers and commands

Local prerequisites and builds are complete. Remaining acceptance work: visual screenshot/manual UI inspection because the Computer Use native pipe was unavailable; a real GitHub Actions run after the normal review and push; and optional live Ollama tests because no server/model is configured.

To resume local development:

```powershell
./scripts/resolve-toolchain.ps1
npm run doctor
./scripts/fetch-mgba.ps1
./scripts/build-mgba.ps1 -Configuration Release
npm ci --prefix apps/desktop
cargo fmt --all -- --check
cargo clippy --workspace --all-targets --locked -- -D warnings
cargo test --workspace --locked
npm run lint
npm test -- --watch=false
npm run build
npm run package
```

Run `npm run dev` for interactive visual validation. Local NSIS installation/startup/schema passed, but screenshot-based UI inspection and remote GitHub Actions remain unverified. No ROM or BIOS was downloaded.

## Follow-up — Tauri standalone Release resource directory (2026-12-03)

O log do job enviado na retomada falhou antes do compilador Rust concluir porque o `tauri.conf.json` referencia `../../../target/third-party-resources/`, que só é preenchido pelo script de preparação do package. O job executa um `cargo build --release` standalone antes do package, portanto esse diretório precisa existir nesse ponto.

`.github/workflows/windows.yml` cria o diretório vazio imediatamente antes de `Rust desktop release build`. O pacote final continua executando `tools/prepare-third-party-bundle.py`, que valida e preenche os avisos, textos SPDX, inventário e fonte mGBA. Evidência local: `cargo build -p kotobaboy-desktop --release --locked` passou após criar o mesmo diretório; em seguida, `npm run build` passou após restaurar a dependência Angular ausente com `npm ci --prefix apps/desktop` (562 pacotes, 0 vulnerabilidades). O aviso SCSS permanece 11,16 KiB/8 KiB.

Nenhum workflow remoto foi executado após a alteração; só uma nova execução no GitHub Actions comprovará a correção do CI remoto.
