# ADR-0004: SQLite e armazenamento local-first

- Estado: Aceito como direção; schema ainda não implementado.
- Data: 2026-12-01

## Decisão

Persistir localmente perfis, progresso, vocabulário e resultados em SQLite. A aplicação funciona sem conta ou serviço remoto e não envia telemetria por padrão. ROMs são identificadas por SHA-256; perfis usam plataforma + hash/revisão; dados derivados registram proveniência e versão.

## Validação e riscos

Projetar migrações transacionais e backups; validar recuperação após encerramento inesperado. Saves e ROMs permanecem locais. Evitar duplicação indevida de dados de ROM; confirmar permissões e licenças dos dados linguísticos antes de redistribuição.
