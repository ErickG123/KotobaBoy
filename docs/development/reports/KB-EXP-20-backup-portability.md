# KB-EXP-20 - Backup, perfis, portabilidade e privacidade

**Status: PARCIAL** — snapshot/preview e restore do banco SQLite com migracao em staging e snapshot automatico pre-restore estao implementados. Arquivos externos, Portable Mode, retencao e QA manual de interrupcao/recuperacao permanecem pendentes.

## Implementacao

- `/backups` cria `.kbbackup` em destino novo com SQLite Online Backup, manifesto versionado, `PRAGMA integrity_check` e SHA-256.
- Preview abre o arquivo somente para leitura e valida integridade, manifesto, schema suportado e checksum calculado.
- Restore exige acao explicita, inspeciona o arquivo novamente em Rust, migra schemas antigos suportados em staging e valida integridade/foreign keys antes de substituir a base aberta.
- Um snapshot do banco atual e criado no mesmo diretorio antes da substituicao e mantido apos sucesso. Se a troca falhar, o codigo tenta restaurar o snapshot anterior. A interface mostra o caminho do rollback e recomenda reiniciar o app para recarregar estado em memoria.
- O arquivo contem somente o banco SQLite. ROMs, BIOS, saves de cartucho, save states, capturas, caches e modelos ficam fora. O hash detecta alteracoes acidentais, mas nao autentica contra adulteracao intencional; nao ha criptografia.

## Requisitos ainda nao concluidos

- Restore de arquivos de save, estados e capturas; rotacao/reten??o; verificacao agendada e minimo de espaco livre.
- Portable Mode, migracao reversivel de diretorio, paths relativos e bloqueio de multiplas instancias.
- Offline Mode global. Providers normais sao locais/desativados/loopback explicito; nao ha download ou telemetria ativos para o toggle bloquear.
- Resource Manager continua somente leitura; limpeza de cache precisa de politica de retencao.
- QA manual de interrupcao, recuperacao pelo rollback, instalacao limpa e fluxo completo na UI.

## Validacao

- `cargo test -p kotobaboy-storage --locked database_backup_restore_preserves_rollback_and_replaces_active_data`: passou; confirma substituicao dos dados e snapshot pre-restore consultavel.
- `cargo test -p kotobaboy-storage --locked database_backup_restore_migrates_older_supported_schema_in_staging`: passou; restaura schema 16 em staging e migra para o schema atual 18 (inclui a migração v17→v18 adicionada em KB-EXP-21).
- `npm run check`: passou; arquitetura 138 TS, testes arquiteturais 9/9, Angular 79/79, workspace Rust 101 ativos/3 integracoes live opcionais ignoradas, formato/lint/rustfmt/Clippy.
- `npm run build`: passou apos os testes finais de migracao; Angular production e Tauri Release locked. Aviso preexistente do emulador: SCSS 10,90 KiB/8 KiB.
- Testes nao simulam kill do processo durante a troca nem substituem QA em desktop/instalacao limpa. Nenhum CI remoto foi consultado.

## Recuperacao

Guarde o `.kbbackup` em local protegido. Revise manifesto e SHA-256 antes do restore. Restaurar substitui todo o banco SQLite local; a ferramenta cria snapshot pre-restore automaticamente no diretorio do banco. Feche e reabra o KotobaBoy apos sucesso. O caminho exibido permite recuperacao manual; nao ha botao de desfazer na UI.

## Rollback

Reverta o commit de codigo sem apagar o banco atual nem os snapshots. Nao reduza `user_version` nem remova tabelas. Se for preciso recuperar dados, encerre o app, preserve uma copia do banco atual e use o arquivo pre-restore indicado pelo resultado apos validar sua integridade.

## Follow-up de qualidade

O snapshot e o hash agora rodam em `spawn_blocking`, mantendo trabalho de arquivo fora da thread de UI. A versão de schema do relatório vem do próprio snapshot verificado.

## Revalidação na retomada — 2026-12-03

Após schema v24, `npm run check` passou (182 TypeScript, arquitetura 9/9, Angular 164/164 e workspace Rust) e `npm run build` passou (Angular production e Tauri Release locked). A cobertura de storage inclui snapshot SQLite online, validação de manifesto/integridade, migração em staging e snapshot anterior ao restore; esses testes não provam recuperação de kill/queda elétrica nem restauração física de arquivos externos.

EXP-20 permanece **PARCIAL**. O arquivo `.kbbackup` contém somente o banco de dados e o SHA-256 detecta corrupção acidental, não adulteração maliciosa. ROMs, BIOS, saves, estados, screenshots, caches e modelos não estão incluídos; Portable/Offline Mode e retenção continuam pendentes.

## Correção de consistência da UI — 2026-12-06

A mensagem de aviso em `apps/desktop/src/app/features/backup/backup.page.html` dizia que restauração não estava disponível, apesar dos botões e do fluxo de preview/restore já implementados. O texto foi corrigido para informar corretamente que restore substitui o banco local e cria previamente um arquivo de rollback no diretório do banco. A mudança é apenas descritiva; os comportamentos e contratos não foram alterados.
