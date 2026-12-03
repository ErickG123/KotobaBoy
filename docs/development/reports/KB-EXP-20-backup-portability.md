# KB-EXP-20 — Backup, perfis, portabilidade e privacidade

**Status: PARCIAL** — foi entregue backup consistente e pré-visualização dry-run somente leitura do banco local. Restauração e relocação de dados não foram expostas porque ainda faltam substituição crash-safe, rollback comprovado e teste end-to-end em instalação limpa.

## Implementação e escopo

- `/backups` abre o diálogo nativo e cria `.kbbackup` somente em destino novo. SQLite Online Backup captura uma visão consistente do banco ativo; o snapshot inclui manifesto de formato/schema/data, passa por `PRAGMA integrity_check`, recebe SHA-256 em leitura limitada e é renomeado do staging.
- O diálogo impede selecionar silenciosamente arquivo existente. O erro mantém o artefato temporário sob limpeza best-effort; o original não é alterado.
- O pacote é só banco de dados: não inclui ROMs, BIOS, saves de cartucho, save states, capturas PNG, caches, modelos ou arquivos de configuração externos. O hash não autentica o arquivo contra adulteração intencional; não há criptografia.
- O backup pode conter notas, histórico e dados pessoais. A interface avisa o usuário antes da criação.
- **Pré-visualização dry-run:** `/backups` abre apenas `.kbbackup`, executa `PRAGMA integrity_check` em conexão SQLite read-only, exige manifesto único/formato suportado e schema não mais novo que o aplicativo, calcula SHA-256 e exibe metadados. Schema antigo é identificado como pendente de migração. Nenhum dado é restaurado ou alterado.

## Requisitos não concluídos

- Restauração, importação em perfil novo, backup pré-restore e rollback: indisponíveis até comprovar troca crash-safe do banco ativo, preservação automática do banco atual em falhas, compatibilidade de dados e recuperação em instalação limpa. A pré-visualização atual não habilita restore.
- Saves de jogo/save states/capturas opcionais, rotação, retenção, verificação agendada e mínimo de espaço: não incluídos.
- Portable Mode, caminhos relativos, migração de diretório e single-instance lock: não implementados; paths atuais dependem das APIs de diretório do sistema.
- Offline: providers de runtime atualmente são locais, desativados ou loopback com ação explícita; não foi introduzido um toggle global porque não há download/telemetria em execução normal a bloquear. Atualização e import de dados locais ainda são fluxos separados.
- Resource Manager continua somente leitura; limpeza destrutiva requer política própria de cache.

## Validação executada

- `cargo test -p kotobaboy-storage --locked database_backup_uses_sqlite_snapshot_and_embeds_versioned_manifest` — passou com snapshot abrível, checksum de integridade `ok`, schema 11 e manifesto esperado.
- `cargo test -p kotobaboy-storage --locked backup_inspection_rejects_corrupt_incomplete_and_newer_schema_files` — passou; backup corrompido/incompleto e schema futuro são recusados.
- `npm run check` — passou após o dry-run: arquitetura 127 TS/9 testes, Angular 59/59, storage 25/25 e demais testes/workspace Rust, formatação, lint e Clippy.
- `npm run build` — passou após a inclusão do preview, com Angular production e Tauri Release. Permanece o aviso de budget SCSS documentado em `status.md`.
- `npm run check` — passou: arquitetura 122 TS, arquitetura 9/9, Angular 55/55, Rust workspace passou incluindo storage 24/24, lint/format/rustfmt/Clippy; 3 integrações OCR/Ollama live foram ignoradas por exigirem modelos/serviços locais.
- `npm run build` — passou Angular production e Tauri Release locked. Aviso de budget existente: SCSS do emulador 10,72 KiB/8 KiB.
- Não foi executado QA manual de destino grande, interrupção do processo ou restauração. Não há teste de backup integral de produção porque o package deliberadamente exporta só o banco nesta entrega.

## Recuperação

O arquivo `.kbbackup` deve ser guardado em mídia protegida e copiado para outro local pelo usuário. Use a pré-visualização para validar o arquivo, mas não substitua manualmente o banco ativo: não há restore suportado. Preservar o banco ativo e testar a futura ferramenta de restauração em cópia descartável é requisito antes de habilitar importação.

## Follow-up de qualidade

O snapshot e o hash agora rodam em `spawn_blocking`, mantendo trabalho de arquivo fora da thread de UI. A versão de schema do relatório vem do próprio snapshot verificado.
