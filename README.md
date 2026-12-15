# KotobaBoy

Aplicativo desktop local-first para estudar japonês com jogos GB, GBC e GBA. O workspace usa Angular, Tauri, Rust e mGBA.

## Estado atual

- ROMs locais são selecionadas pelo diálogo nativo, identificadas por SHA-256 e catalogadas no SQLite do usuário. O app não distribui jogos ou BIOS.
- mGBA 0.10.5 compila no Windows x64; fixtures homebrew GB/GBC/GBA exercitam a FFI e a produção real de frames.
- Player Angular/Tauri com Canvas, teclado/gamepad, pausa, reinício, save states e SRAM local automática vinculada ao hash da ROM. Áudio PCM do mGBA toca pelo Web Áudio após interação do usuário; saída audível, controles físicos e jogabilidade ainda precisam de validação manual.
- OCR local opcional com seleção de região, worker Python cancelável, pré-processamento selecionável, revisão manual e tokenização Lindera/IPADIC. Ao salvar o diálogo, o recorte original e o histórico ficam localmente; SHA-256, ROI nativa, modo usado, revisão do modelo e duração ficam associados ao registro. O histórico permite correção e exclusão, removendo o recorte quando não houver outro registro que o use. Imagens não são enviadas a serviços externos.
- JMdict/KANJIDIC2 podem ser baixados com hashes fixos e importados para SQLite no diretório de dados do usuário. A busca de palavras/kanji está ligada à interface.
- Tokens analisados podem ser salvos no caderno local de vocabulário com leitura, lema e frase de origem; o caderno permite consultar e remover palavras.
- Tradução opcional via Ollama local exige consentimento explícito e envia o texto japonês editado. Incluir contexto é uma opção separada; limita-se a até três diálogos corrigidos da mesma ROM e sessão local, com máximo de 1.000 caracteres, e esse contexto também é enviado ao Ollama. O cache local considera texto, contexto, provedor, modelo e revisão do prompt. A resposta é transmitida em streaming e pode ser cancelada; frames, ROMs e saves não são enviados.

Na tela do emulador, teclado e botões do gamepad podem ser remapeados localmente; o áudio inclui volume/mute e a imagem pode ocupar a tela cheia com escala inteira. A fila de áudio é descartada ao pausar ou trocar de jogo. A audibilidade real ainda requer validação manual.

## Requisitos Windows x64

Node 24.18.0/npm 11.5.2, Rust 1.98.1 MSVC, Visual Studio C++ x64, Windows SDK 10.0.26100, WebView2, CMake 3.25 até 3.x e Ninja 1.11.1+. `.nvmrc`, `packageManager` e `config/toolchain.json` centralizam as versões. Execute `./scripts/resolve-toolchain.ps1` para resolver Node/CMake/Ninja; versões compatíveis são reutilizadas e versões incompatíveis ficam isoladas em `.tools/`. `npm run doctor` verifica a máquina; `npm run bootstrap:check` apenas diagnostica. Em uma máquina nova, `./scripts/bootstrap-windows.ps1 -Install` instala os requisitos de sistema e restaura npm, Cargo, mGBA, dados linguísticos e OCR. Use `-SkipOptional` para não preparar o OCR/modelo. O workload MSVC pode abrir o Visual Studio Installer para confirmação interativa e exigir elevação ou reinício.

## Instalar o dev preview local

O projeto nao publica um instalador para download. Para criar e instalar o preview neste checkout, use uma maquina Windows x64 com os requisitos acima:

```powershell
./scripts/resolve-toolchain.ps1
npm ci --prefix apps/desktop
./scripts/fetch-mgba.ps1
./scripts/build-mgba.ps1 -Configuration Release
npm run package
$installer = Resolve-Path 'target/release/bundle/nsis/KotobaBoy_0.1.0_x64-setup.exe'
Start-Process -FilePath $installer.Path -Wait
```

O instalador e unsigned e destinado a desenvolvimento/avaliacao, nao e um release de producao. Ele inclui os avisos/licencas e a fonte do mGBA, mas nao inclui ROMs, BIOS, worker/modelo OCR nem base de dicionario. O modo `embedBootstrapper` executa o instalador do WebView2 junto com o NSIS e requer internet se o runtime precisar ser baixado ([documentacao oficial Tauri](https://v2.tauri.app/distribute/windows-installer/#webview2-installation-options)). O executavel instalado pode ser iniciado pelo menu Iniciar apos a instalacao.

### Configurar o OCR no app instalado

O OCR e opcional e nao vem no instalador. Em PowerShell, na raiz deste checkout, prepare o ambiente Python e baixe/verifique o modelo fixado:

```powershell
./scripts/setup-ocr.ps1
./scripts/fetch-ocr-model.ps1

$root = (Resolve-Path .).Path
$ocrPaths = @{
  KOTOBA_OCR_PYTHON = Join-Path $root 'services/ocr-worker/.venv/Scripts/python.exe'
  KOTOBA_OCR_WORKER = Join-Path $root 'services/ocr-worker/worker.py'
  KOTOBA_MANGA_OCR_MODEL = Join-Path $root 'data/models/manga-ocr-base'
}

foreach ($name in $ocrPaths.Keys) {
  $path = $ocrPaths[$name]
  if (-not (Test-Path $path)) { throw "Caminho OCR ausente: $path" }
  [Environment]::SetEnvironmentVariable($name, $path, 'User')
  Set-Item -Path "Env:$name" -Value $path
}

./scripts/doctor-ocr.ps1
```

O bloco salva os tres caminhos no ambiente do usuario do Windows e tambem na sessao atual do PowerShell. Feche completamente e abra novamente o KotobaBoy pelo menu Iniciar para o processo receber a configuracao; se o app continuar mostrando **Nao configurado**, saia e entre no Windows ou inicie o app em uma nova sessao. Para iniciar o modo de desenvolvimento no mesmo terminal, rode `npm run dev` depois do bloco acima. A tela Configuracoes apenas exibe o estado do worker; ela nao edita os caminhos. Se mover este checkout, atualize as variaveis para os novos caminhos. Consulte tambem `./scripts/doctor-ocr.ps1` para diagnosticar ambiente, dependencias e modelo.

## Desenvolvimento

Em uma máquina nova, execute `./scripts/bootstrap-windows.ps1 -Install` em PowerShell. Depois abra um novo terminal e valide com `npm run doctor`.

```powershell
npm run dev
```

Para dados locais de dicionário:

```powershell
npm run language:data:fetch
npm run language:data:import
python tools/verify-language-data.py "$env:APPDATA/com.kotobaboy.desktop/language-data.sqlite3"
```

Para configurar OCR local (opcional):

```powershell
./scripts/setup-ocr.ps1
./scripts/fetch-ocr-model.ps1
$root = (Resolve-Path .).Path
$env:KOTOBA_OCR_PYTHON = Join-Path $root 'services/ocr-worker/.venv/Scripts/python.exe'
$env:KOTOBA_OCR_WORKER = Join-Path $root 'services/ocr-worker/worker.py'
$env:KOTOBA_MANGA_OCR_MODEL = Join-Path $root 'data/models/manga-ocr-base'
./scripts/doctor-ocr.ps1
npm run dev
```

O modelo Manga OCR não está incluido no instalador. O benchmark sintético observou falsos positivos em captura vazia e erros em texto pixelado pequeno; revise todo resultado. Na tela do emulador, a opção Pausar ao capturar preserva a tela durante o OCR e retoma o jogo automáticamente quando aplicável. O modo imersão oculta a tradução e seus controles sem apagar o texto reconhecido ou a análise.

O instalador atual é um **dev preview**: o OCR requer Python 3.12 x64 e o ambiente local configurado acima. O executável não inclui o worker Python nem o modelo Manga OCR. O bundle NSIS inclui `third-party/` com inventário, notices/licenças completas e a fonte mGBA correspondente. A matriz de validação indica o que foi e não foi executado no desktop.

Padrão inicial do teclado: setas movem; Z/X são A/B; Enter/Backspace são Start/Select; A/S são L/R no GBA. Teclas e botões do gamepad são remapeáveis. Perder foco libera os controles.

## Solucao de problemas

- **Node, Rust, CMake, Ninja, MSVC, SDK ou WebView2 ausente/versao errada:** rode `npm run doctor`. `npm run bootstrap:check` somente diagnostica; `./scripts/bootstrap-windows.ps1 -Install` solicita instalacoes fixadas via winget e pode exigir permissao administrativa, Visual Studio Installer ou reinicio. Depois, abra um novo terminal e repita o doctor.
- **Falha no build nativo/FFI:** confira `native/dependencies.lock.json`; rode `./scripts/fetch-mgba.ps1` e `./scripts/build-mgba.ps1 -Configuration Release`. O log detalhado fica em `native/build/mgba-x64-release/build.log`. O build valida o commit pinado e exige o workload C++ x64 do Visual Studio; nao edite nem substitua o checkout mGBA para contornar erros.
- **OCR aparece como “Não configurado”:** feche e reabra o app depois de definir `KOTOBA_OCR_PYTHON`, `KOTOBA_OCR_WORKER` e `KOTOBA_MANGA_OCR_MODEL`. Para o app instalado pelo menu Iniciar, grave-as no ambiente `User` do Windows conforme [Configurar o OCR no app instalado](#configurar-o-ocr-no-app-instalado); para `npm run dev`, defina-as no mesmo PowerShell que inicia o app. Rode `./scripts/doctor-ocr.ps1` e confira se os tres caminhos existem. A tela Configuracoes e somente um indicador de status.
- **Dicionario sem resultados:** rode `npm run language:data:fetch`, `npm run language:data:import` e `npm run language:data:verify`. Isso baixa arquivos de dados com hash fixo; requer rede apenas durante o provisionamento. A base fica no diretorio de dados do usuario, fora do instalador.
- **Ollama nao aparece disponivel:** inicie Ollama localmente em `127.0.0.1:11434`, instale um modelo por conta propria e rode `./scripts/doctor-ollama.ps1`. O app nao baixa modelos automaticamente; a traducao e opcional e pede consentimento na interface.
- **WebView2 ausente no desenvolvimento:** rode `npm run doctor`; se necessario, use o bootstrap documentado ou instale o runtime WebView2 pelo instalador oficial da Microsoft. O instalador KotobaBoy usa o modo bootstrapper do WebView2 para o preview.

## Comandos

```powershell
npm run doctor
npm run bootstrap:check
npm run lint
npm run check:architecture
npm run test:architecture
npm test
npm run build
npm run build:desktop
npm run package
npm run check
npm run rust:fmt
npm run rust:clippy
npm run rust:test
npm run test:e2e:smoke
npm run test:e2e:web
npm run test:e2e:desktop
```

O artefato mGBA deve ser compilado antes do build Rust. Dependencias estáo fixadas nos lockfiles.

## Privacidade e licenças

Use apenas ROMs que você possui. Nao copie ROMs, BIOS, saves, modelos OCR, datasets ou caches para o Git. JMdict/KANJIDIC2 são derivados de dados EDRDG sob termos CC BY-SA 4.0 e exigem atribuição e preservação dos avisos; veja os relatórios de fase e a licença oficial. A tradução e local e opcional.

## Documentação

- [Roadmap](docs/roadmap/roadmap.md)
- [Backlog posterior ao KB-00..09](docs/roadmap/backlog.md)
- [Pacote de expansão funcional](docs/roadmap/expansao/README.md)
- [Estado e evidencias](docs/development/status.md)
- [Matriz de aceitacao desktop](docs/development/acceptance-matrix.md)
- [Arquitetura](docs/architecture/overview.md)
- [Organização de código e limites arquiteturais](docs/architecture/code-organization.md)
- [Fases KB-00 a KB-09](docs/development/phases/)
- [Relatorios](docs/development/reports/)
- [Toolchain](docs/development/toolchain.md)
- [Frontend Angular](docs/development/angular-cli.md)
- [Third-party notices and package inventory](docs/development/THIRD_PARTY_NOTICES.md)
