# KB-EXP-18 — Providers e sistema de extensões

**Status: PARCIAL** — catálogo informativo dos providers internos e declarativos; código externo continua bloqueado por falta de sandbox verificável.

## Auditoria e decisões

- Providers existentes: worker OCR local, `DisabledTranslation` e `OllamaLocalProvider` em loopback, dados Lindera/IPADIC, catálogo gramatical conservador, Web Speech do sistema, exportações locais e core mGBA.
- Há imports declarativos com validação/previews em glossários e perfis de jogo. Esses formatos não executam código.
- Nenhum executor de plugins, carregador de DLL, SDK ou processo filho isolado com limites foi encontrado. Uma tela de permissões sem host mediation/sandbox criaria promessa falsa. Terceiros permanecem com estado bloqueado.
- `grammar_ruleset_version` expõe a versão real do catálogo local. Modelos Ollama só são consultados após ação explícita; checagem de vozes verifica somente metadados locais (`localService`, idioma ja), sem emitir fala.

## Requisitos e evidências

| Requisito | Implementação | Evidência |
|---|---|---|
| Catálogo interno | Tela `/extensions` lista domínios, execution mode, versão, capacidades, escopo e health dos providers atuais | `provider-registry.util.ts`; `npm run check` |
| Configuração e status reais | OCR/dictionary/grammar verificados no refresh; modelos Ollama e vozes locais requerem ação | comandos Tauri `ocr_status`, `language_data_release`, `grammar_ruleset_version`, `local_ollama_models`; Web Speech local |
| Fallback offline | Provider Disabled permanece listado como fallback sem texto/rede; Ollama limitado a loopback | `provider-registry.util.spec.ts` cobre `not-checked` quando não consultado e fallback pronto |
| Declarativos | Link para perfis/glossário existentes, que importam dados após validação | páginas existentes `/game-profiles` e `/glossary` |
| Bloqueio seguro de extensões executáveis | extensão de terceiros marcada blocked; nenhuma execução, segredo, API de ROM ou rede concedida | teste verifica estado `blocked`; decisão registrada por ausência de isolamento real |
| Build e regressão | `npm run check` passou: arquitetura, format/lint, Angular 55/55, Rust fmt/Clippy, workspace Rust 80 passou/3 integrações live ignoradas. `npm run build` passou Angular production + Tauri Release locked | validação local Windows x64 |

## Limitações e aceite pendente

- O catálogo é informativo; não persiste configuração de provider por perfil, não instala/remove extensões, não muda provider do tradutor e não fornece API versionada a consumidores além das integrações já existentes.
- Não há manifesto executável externo, SDK, kill/restart, sandbox Windows, medição de recursos por plugin, grant revogável, sample extension executável ou fixtures maliciosas. Esse escopo continuará bloqueado até isolamento de processo com permissões mediadas e limites testados.
- O check de modelo Ollama consulta somente localhost, mas seus testes live de provider (servidor/modelo configurados) foram ignorados no gate padrão; não registro integração live nesta fase.
- QA manual final: verificar ausência de probing automático de Ollama, clicar para checar somente loopback, ver status de voice sem áudio, conferir imports declarativos e confirmar ausência de ação para ativar código de terceiros. Não foi executado CI remoto.

## Rollback

Sem migração. Remova `/extensions`, o command `grammar_ruleset_version`, a feature `extensions` e seu item de navegação. Os providers internos e importers declarativos existentes não dependem do catálogo.

## Revalidação na retomada — 2026-12-03

`npm run check` passou após schema v24 (182 TypeScript, arquitetura 9/9, Angular 164/164 e workspace Rust) e `npm run build` passou (Angular production e Tauri Release locked). O registro atual contém providers internos/declarativos e reporta saúde real; Ollama usa loopback e requer ação explícita. Nenhum código de terceiros é executado. Sem sandbox Windows com permissões mediadas e limites demonstráveis, o bloqueio de executáveis externos segue sendo o comportamento correto.

EXP-18 permanece **PARCIAL**. Não foi adicionado SDK/manifesto executável nem simulação de permissões revogáveis.
