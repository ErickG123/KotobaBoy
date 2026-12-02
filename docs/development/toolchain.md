# Toolchain fixada

Registro de seleção em 2026-12-01. Fontes de compatibilidade: [pré-requisitos oficiais Tauri](https://v2.tauri.app/start/prerequisites/) e [matriz oficial Angular](https://angular.dev/reference/versions).

| Ferramenta | Fixação/requisito | Observação |
|---|---|---|
| Node.js | 24.18.0, `.nvmrc` | Angular 22.3 requer Node `^22.22.3 || ^24.15.0 || ^26.0.0`; MSI x64 oficial fixado por SHA-256 no bootstrap. |
| Angular / CLI | 22.3.0 | Versão estável reportada pelo registry npm no momento da execução. |
| Rust | 1.98.1 stable, `x86_64-pc-windows-msvc` | Instalado via rustup; arquivo `rust-toolchain.toml` fixa canal e componentes rustfmt/clippy. |
| Tauri CLI | 2.13.0 | Dependência local do app. |
| npm | 11.5.2 observado | Lockfile npm para instalação reproduzível. |
| CMake / Ninja | CMake 3.27.4; Ninja 1.11.1 | Presentes no PATH; o doctor exige essas versões e o CI as instala explicitamente. |
| MSVC | VS Community 2026 18.10.1; MSVC 14.51.36231 | `vswhere` encontra instalação e componente VC. `cl.exe` precisa de vcvars/Developer PowerShell. |
| Windows SDK | 10.0.26100 | Header/lib detectados; bootstrap usa ID winget `Microsoft.WindowsSDK.10.0.26100`, doctor detecta a instalação. |
| WebView2 | Runtime 158.0.4370.45 no registro | Encontrado em `HKLM` EdgeUpdate Client. |
| Python | 3.12.3 x64 | Observado; adequação do stack torch/Manga OCR deverá ser comprovada na KB-06. |

## Comandos de verificação

```powershell
.\scripts\doctor.ps1
rustup show
node --version; npm --version
rustc -Vv; cargo --version
cmake --version; ninja --version
py -0p
```

`doctor.ps1` usa `vswhere`, verifica os números fixados de Node/npm/Rust e inspeciona SDK/WebView2 sem alterar PATH. `bootstrap-windows.ps1` não instala nada sem `-Install`; o Node usa MSI oficial com assinatura e SHA-256 verificados. A instalação de workloads MSVC/SDK pode exigir Visual Studio Installer e reinício.
