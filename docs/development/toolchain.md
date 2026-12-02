# Toolchain fixada

Registro de seleção em 2026-12-01. Fontes de compatibilidade: [pré-requisitos oficiais Tauri](https://v2.tauri.app/start/prerequisites/) e [matriz oficial Angular](https://angular.dev/reference/versions).

| Ferramenta | Fixação/requisito | Observação |
|---|---|---|
| Node.js | `.nvmrc` (24.18.0) | Angular 22.3 requer Node `^22.22.3 || ^24.15.0 || ^26.0.0`; 24.18.0 está instalado isoladamente em `.tools/node/`, checksum do arquivo oficial validado. |
| Angular / CLI | 22.3.0 | Versão estável reportada pelo registry npm no momento da execução. |
| Rust | 1.98.1 stable, `x86_64-pc-windows-msvc` | Instalado via rustup; arquivo `rust-toolchain.toml` fixa canal e componentes rustfmt/clippy. |
| Tauri CLI | 2.13.0 | Dependência local do app. |
| npm | 11.5.2 observado | Lockfile npm para instalação reproduzível. |
| CMake | mínimo 3.25.0, abaixo de 4.0; preferido 3.27.4 | Reutiliza qualquer versão compatível. Versões incompatíveis são obtidas em `.tools/` do release oficial e verificadas pelo checksum oficial. mGBA 0.10.5 mantém políticas legadas; CMake 4 remove políticas anteriores a 3.5. |
| Ninja | mínimo 1.11.1; preferido 1.11.1 | Reutiliza versões compatíveis, inclusive superiores; instala 1.11.1 isoladamente somente quando ausente/incompatível e valida SHA-256 do release. |
| MSVC | Visual Studio 2022 Build Tools, Native Desktop C++ x64 | Validado na maquina de substituicao: Build Tools 17.14.45, toolset 14.44.35207; `cl/link/lib/rc` x64 encontrados por `vswhere`. |
| Windows SDK | 10.0.26100 | Header/lib detectados; bootstrap usa ID winget `Microsoft.WindowsSDK.10.0.26100`, doctor detecta a instalação. |
| WebView2 | Runtime 158.0.4370.45 no registro | Encontrado em `HKLM` EdgeUpdate Client. |
| Python | 3.12 x64 para OCR; 3.12.10 instalado por usuario | Venv CPU-only restaurado com lock; `pip check`, Manga OCR e modelo pinado validados por inferencia. `torchvision` opcional usa fallback Pillow. |

## Comandos de verificação

```powershell
.\scripts\doctor.ps1
rustup show
node --version; npm --version
rustc -Vv; cargo --version
cmake --version; ninja --version
py -0p
```

`.nvmrc` e `config/toolchain.json` alimentam `resolve-toolchain.ps1` para Node/CMake/Ninja. O script verifica os executáveis candidatos, seleciona a versão Node exata e qualquer CMake/Ninja compatível; instalações isoladas ficam em `.tools/` e entram apenas no PATH do processo (e em `$GITHUB_PATH` no CI). O npm 11.5.2 é validado pelo `packageManager` do `package.json`. O pin CMake 3.27.4 foi uma escolha de reprodutibilidade, não o mínimo do shim (3.25); CMake 4 não é usado porque o mGBA fixado declara políticas CMake 3.1. Ninja 1.11.1 é o piso conservador baseado na versão previamente aprovada, e versões superiores são aceitas. O erro anterior do Chocolatey ocorreu porque o workflow sempre tentou instalar pins antigos sobre pacotes mais novos. Agora ele reutiliza versões compatíveis e isola CMake 3.27.4 quando necessário, sem `--force` ou downgrade global. `doctor.ps1` verifica a política. `bootstrap-windows.ps1` não instala nem restaura nada sem `-Install`; `restore-windows.ps1` pula `npm ci` quando lockfile e instalação local conferem, deixa Cargo usar o cache e evita importar sobre uma base linguística já existente. Se a instância VS já existir sem VC x64, o bootstrap abre `setup.exe modify` no modo interativo (sem `--wait`, que não é aceito por esse comando); workloads e SDK podem exigir elevação/reinício.
