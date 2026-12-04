# KB-EXP-17 — Component Manager e Resource Manager

**Status: PARCIAL** — inventário local e uso de pastas conhecidas disponíveis; instalação, atualização e remoção estão bloqueadas até catálogo confiável e transações seguras.

## Auditoria e decisão

- Dev tooling já tinha `doctor.ps1`/bootstrap e o runtime expõe saúde do emulador, OCR, dicionário e audio CPAL. O app já usa dados locais no `app_data_dir` e cache de recortes em `app_cache_dir`.
- Não há catálogo versionado assinado que permita baixar/atualizar/remover componentes opcionais. OCR e TTS dependem de provisionamento externo ou do sistema; a linguagem tem dado release opcional; mGBA e CPAL são parte do binário.
- Por isso, `/component-manager` exibe estados observados e reporta dimensões/versões que não são conhecidas como indisponíveis. A consulta opcional de modelos Ollama é acionada somente por botão e se limita ao provider localhost existente.
- `resource_usage` lê somente bancos em caminhos fixos e varre um único nível de `captures` e `ocr-crops`. A varredura pula symlinks, limita a 5.000 entradas, não segue subpastas e sinaliza total parcial; nenhum arquivo é apagado.

## Requisitos e evidências

| Requisito | Implementação | Evidência |
|---|---|---|
| Status de componentes locais | mGBA, áudio, worker OCR, dados japoneses, provider Ollama e TTS do sistema diferenciados por controle/estado | saúde, `emulator_status`, `ocr_status`, `language_data_release`; Ollama só sob ação do usuário |
| Resource Manager | tamanhos de DB/capturas/cache e contagens em diretórios locais conhecidos; leitura sem mutação | comando Tauri `resource_usage`; teste `resource_scan_counts_only_files_under_the_given_directory` |
| Guardrails de varredura | caminho raíz fixo, sem seguir symlinks, não desce subpastas, máximo 5.000 entradas e estado parcial | teste verifica arquivo direto e subdiretório não percorrido |
| Atualização/remover/descarregar | ações não expostas sem catálogo verificado, espaço/consentimento/transação/rollback | documentado como indisponível em vez de simulado |
| Build e regressão | `npm run check` passou: arquitetura, lint/formato, Angular 53/53, Rust fmt/Clippy, workspace Rust 80 passou/3 integrações live opcionais ignoradas; `npm run build` passou Angular production + Tauri Release locked | comandos executados localmente em Windows x64 |

## Limitações e QA pendente

- Os números de captura/cache podem ser parciais em presença de subpastas ou ao alcançar o limite; nenhum cleanup, estimativa de espaço livre, instalação offline, resume/rollback ou locking de componente foi implementado.
- Tamanhos e versões de OCR/modelo, vozes TTS, pacotes do sistema e Ollama não são inferidos. Nenhum script executável é baixado por manifesto.
- Não houve instalação limpa em outra máquina, simulação de disco cheio/interrupção/concorrência, teste do provider Ollama na UI ou QA visual. A sessão final de QA deve conferir que atualizar inventário não altera arquivos e que a consulta localhost só ocorre após clique.

## Rollback

Não há migration nem dependência nova. Remova `commands::components`, o comando `resource_usage`, a rota `/component-manager` e a feature `component-manager`. Dados de usuário nunca são modificados nesta fase.

## Revalidação na retomada — 2026-12-03

`npm run check` passou após schema v24 (182 TypeScript, arquitetura 9/9, Angular 164/164 e workspace Rust) e `npm run build` passou (Angular production e Tauri Release locked). O inventário continua read-only: usa raízes de dados fixas, varredura rasa limitada e não segue symlinks. Não há catálogo assinado/confiável; por isso download, instalação, atualização, remoção e cleanup continuam indisponíveis, sem transação fictícia.

EXP-17 permanece **PARCIAL**. Desbloqueio exige catálogo de release versionado com origem/integridade/licença e desenho de transação com staging/rollback, além de teste em perfil Windows limpo.
