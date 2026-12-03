# KotobaBoy threat model — release gate

**Status: PARCIAL; revisão de código, não pentest.** Esta avaliação cobre o desktop local na árvore atual. Não prova isolamento contra malware executado com a conta do usuário, exploração nativa de ROM, nem comportamento de uma instalação limpa. Atualize após mudança de IPC, importação, providers ou empacotamento.

## Ativos e fronteiras

- ROM e saves escolhidos pelo usuário; core mGBA nativo chamado por um shim C ABI.
- Banco SQLite em AppData, histórico de jogos e tentativas de estudo, snapshots de leitura salvos explicitamente por perfil, perfis, vocabulário, notas e backups `.kbbackup`.
- Capturas PNG temporárias/persistidas e worker Python/Manga OCR local.
- Texto de diálogo e contexto enviados, somente após ação explícita, ao serviço Ollama local em `127.0.0.1:11434`.
- WebView Angular → comandos Tauri registrados em `apps/desktop/src-tauri/src/main.rs`.
- Dependências npm/Cargo/Python, mGBA fixado e workflow GitHub Actions.

## Riscos verificados

| ID | Ameaça e impacto | Controles comprovados no código | Risco residual / gate |
|---|---|---|---|
| TM-01 | WebView comprometida tenta ler arquivos, iniciar shell ou abrir rede remota. | `capabilities/default.json` dá apenas `core:default` e `dialog:default`; não há plugin shell/filesystem. CSP limita scripts a `'self'`, conexão a IPC e `127.0.0.1` não é aberto pela CSP. Comandos são registrados individualmente em `main.rs`. | `style-src 'unsafe-inline'` permanece para o frontend. Revisar cada comando e capabilities na release; nenhuma auditoria dinâmica de WebView foi executada. |
| TM-02 | ROM maliciosa ou arquivo de estado explora o core nativo, causa corrupção ou encerra o processo. | mGBA é isolado em `emulator-mgba`/`emulator-mgba-sys`; limites de ROM (64 MiB), frame e estado são explícitos; ABI conferida; blocos `unsafe` documentados no wrapper. Fixtures homebrew reais passam testes de GB/GBA e estado. | Core nativo não roda em sandbox. Não há fuzzing, corpus adversarial ou revisão independente da FFI; risco alto até threat review e teste nativo adicionais. |
| TM-03 | PNG preparado causa traversal, leitura arbitrária ou consumo excessivo no OCR. | Limite de 8 MiB/16 MP antes do worker; worker resolve o caminho e exige arquivo sob diretório temporário privado, valida formato, bytes e dimensões com Pillow. Inferência é única, cancelável, tem timeout de 90 s e ocorre fora do loop do emulador. | Python/modelo não estão isolados por sandbox/limite de memória. PNGs complexos ainda podem exigir CPU/RAM altos; teste live, carga e encerramento controlado continuam gates. |
| TM-04 | Erros do OCR expõem caminhos pessoais em logs ou mensagens IPC. | Worker só envia mensagens allowlisted; outros erros mostram o tipo sem `str(error)`. O processo nativo drena e descarta todo `stderr` porque Manga OCR/PyTorch podem registrar o caminho local do modelo. Teste Python verifica que um caminho local não vaza; Clippy e testes do crate OCR passaram após o ajuste. | Confirmar logs do WebView/instalador no QA; nenhum collector central foi auditado nesta revisão. |
| TM-05 | Texto de jogo injeta instruções ou contexto privado em tradução. | Provider Disabled existe; tradução Ollama é opt-in por ação, força loopback, desativa proxy e redirects, limita texto/contexto/glossário e cita entrada como conteúdo não confiável. Requests têm timeout e cancelamento; testes de prompt-injection e limite passam. | A API Ollama local não é autenticada por KotobaBoy; qualquer processo local capaz de escutá-la pode ver o texto. Não transmitir para endpoint remoto. Modelo Ollama pode ter origem/licença próprias que precisam ser verificadas. |
| TM-06 | Arquivo de backup adulterado ou incompatível sobrescreve progresso. | Export usa SQLite Online Backup, integrity check, manifesto e SHA-256. Preview abre `.kbbackup` em modo read-only e verifica integridade, manifesto/formato/schema/tabelas/hash. Restore valida a origem, migra em banco temporário, roda integrity/foreign-key checks, cria snapshot pré-restore e oferece rollback pelo arquivo retornado; testes cobrem troca de dados e migração de schema antigo. | SHA-256 não autentica autoria. O arquivo de rollback permanece desprotegido e a recuperação exige ação do usuário. Não há teste de interrupção abrupta durante substituição ou falha física de disco; o swap online não deve ser descrito como crash-proof. |
| TM-07 | Perda/exfiltração de histórico pessoal. | Banco, snapshots de leitura e capturas OCR permanecem locais; salvar texto de leitura exige ação explícita e associação a perfil. Histórico de leitura guarda apenas texto reconhecido e metadados, não o PNG original nem seu caminho. Exports/backups são explicitamente acionados; backup exclui ROM/BIOS/modelos. Sem telemetria configurada no fluxo normal verificado. | Dados não são criptografados pelo backup; permissões/criptografia de disco ficam a cargo do Windows. Política global de rede e Portable Mode não implementados. Conteúdo salvo por perfil pode incluir texto pessoal; revisar antes de compartilhar backup/export. |
| TM-08 | Supply-chain comprometida altera dependência, toolchain ou artefato. | Lockfiles npm/Cargo; Actions fixadas por SHA; cache inclui versões/lockfiles; mGBA, dataset e modelo têm revisões/checksums documentados; pacotes incluem inventário/notices; workflow tem `contents: read`. | Runs `47034402097` e `47039522123` passaram por Angular production e falharam em Rust desktop release; API informa exit code 1 e os logs respondem 403. Build local passou, mas causa remota segue indeterminada. Não há assinatura de release nem provenance verificados nesta fase. Auditoria completa de dependências/licenças e SBOM final continuam pendentes. |
| TM-09 | Importação de archive usa path traversal ou script executável. | EXP-21A aceita TXT e PNG individual; PDF/EPUB/CBZ/HTML não são abertos e código externo de extensões permanece bloqueado. | Não há parser de archive para auditar; reavaliar traversal e limites se esses formatos forem adicionados. |
| TM-10 | Erro durante encerramento ou gravação perde saves. | SRAM é gravada no fechamento; backups de slots têm rotação e recuperação testada; encerramento Tauri chama flush antes de fechar. | QA manual de fechar/reabrir ROM, instalação, falta de espaço e desligamento abrupto permanece obrigatório. |

## Validações que sustentam esta revisão

- `npm run check` (2026-12-03): arquitetura 139 TS/9 testes, lint/format, Angular 81/81, rustfmt, Clippy e Rust workspace 103 testes ativos passaram; três integrações live opcionais foram ignoradas por dependerem de modelo/serviços locais. O soak de áudio de 30 min passou após compensação adaptativa no resampler; veja os contadores e o limite no relatório EXP-22.
- `npm run build`: Angular production e Tauri Release locked passaram localmente; aviso SCSS existente é 10,90 KiB contra budget de 8 KiB.
- `python -m unittest discover -s services/ocr-worker/tests -v`: protocolo OCR — 4 testes passaram. `python -m unittest discover -s tools/ocr-benchmark -v`: ground truth Unicode — 1 teste passou.
- `./scripts/build-mgba.ps1 -Configuration Release`: build nativo e CTest `mgba-shim-smoke` 1/1 passaram. Isso é smoke nativo, não teste visual do desktop.
- `python -m unittest discover -s services/ocr-worker/tests -v`: protocolo OCR — 4 testes passaram após a sanitização de erros.
- `cargo test -p kotobaboy-storage --locked backup_inspection_rejects_corrupt_incomplete_and_newer_schema_files`: valida arquivo corrompido/incompleto e schema futuro.
- `.github/workflows/windows.yml`: Actions fixadas por SHA e etapas frontend/Rust separadas. O executável `gh` não está instalado, então o estado do run disparado pelos commits atuais não foi consultado. Os dois runs previamente documentados falharam em Rust Release e os logs exigiram autenticação; não há evidência de CI remoto verde neste relatório.

## Ações de bloqueio antes de release

1. Resolver e observar CI remoto verde para o commit atual.
2. Concluir QA desktop: áudio e dispositivo, responsividade durante OCR, instalação/upgrade, backup e regressões de dados.
3. Fechar revisão de sandbox/FFI, threat model de imports e licenças/SBOM do bundle.
4. Exercitar em QA a restauração/cancelamento/migração em cópia descartável e recuperação pelo snapshot pré-restore; ainda falta teste de interrupção abrupta e power loss.
5. Coletar benchmark pareado e soak com duração mínima de 30 minutos no build a ser aceito; a evidência de soak deve identificar máquina, hash e build.

Até esses gates terem evidência, EXP-22/23 continuam parciais/bloqueadas e nenhuma release deve ser publicada.
