# Prompt de retomada — EXP-05 e fases restantes

Retome o trabalho no repositório KotobaBoy a partir do último commit local. Antes de editar, leia `AGENTS.md`, este prompt e `docs/roadmap/expansao/prompts/RETOMADA-EXP-21A-E-DEMAIS-FASES.md`; inspecione `git status`, histórico, `docs/roadmap/expansao/PENDENCIAS.md`, `docs/development/status.md`, acceptance matrix e os prompts/relatórios das próximas fases. Preserve alterações existentes e não repita push: `origin/main` já recusou escrita com HTTP 403.

## Estado confirmado até 2026-12-03

- EXP-01 a EXP-04 receberam implementações locais descritas no prompt de retomada anterior. EXP-04 permite aplicar manualmente ao OCR Lab perfis OCR do hash exato da ROM ativa quando imagem e console têm proporções compatíveis; memória/tiles/hooks seguem indisponíveis pelo runtime.
- EXP-05 tem schema SQLite v6, glossário global/por ROM, JSON e CSV com prévia, validação/deduplicação e importação transacional. O glossário enviado ao Ollama é opt-in; o cache local diferencia texto, contexto, provider, modelo e versão do prompt.
- CSV foi validado em `npm run check` e `npm run build`: arquitetura 173 TypeScript/9 regras, Angular 153/153, workspace Rust (114 testes ativos; 3 integrações live opcionais ignoradas), formato/lint/rustfmt/Clippy passaram. Build Angular/Tauri Release passou; aviso do SCSS do emulador: 11,16 KiB/8 KiB. Não houve package, instalação, QA manual ou CI remoto nesta etapa.
- EXP-05 continua PARCIAL. Restam variantes natural/literal/explicativa, revisão humana com histórico/rollback, busca aproximada apenas como sugestão e conexão de `excludeFromReview` aos consumidores existentes. Não há provider remoto aprovado/configurado; comparação externa, credenciais, rate limit, circuit breaker e custo devem permanecer ausentes até existir requisito/provider aprovado.
- O usuário pediu pausar o desenvolvimento depois desta leva. Este checkpoint encerra essa pausa; não considere QA manual como aprovado. Ao retomar, retome a EXP-05 e depois siga as próximas fases incompletas na ordem/dependências dos prompts, atualizando relatório, status, matriz e QA em cada fase.

## Próximo trabalho autorizado ao retomar

1. Audite o resultado CSV e o estado migratório atual; preserve o parser limitado, neutralização de fórmula e compatibilidade JSON. Corrija apenas falhas observáveis.
2. Implemente requisitos restantes da EXP-05 que forem seguros/local-first, incluindo contratos, migrações, testes e UX para variantes e revisão humana reversível; a busca aproximada deve ser só sugestão e nunca cache exato automático. Conecte `excludeFromReview` aos consumidores existentes sem apagar texto de diálogo. Não invente tradução, classificação ou métricas.
3. Se uma exigência depender de provider externo, API inexistente ou decisão de licenciamento, registre-a como bloqueada/não aplicável com condição objetiva de desbloqueio; não adicione rede/chaves por suposição.
4. Execute `npm run check` e `npm run build`, mais validações focalizadas pertinentes. Atualize `KB-EXP-05-translation-memory.md`, status, acceptance matrix, QA e pendências com resultados realmente observados; crie commit local quando a fase estiver validada. Não publique release/instalador nem tente push sem credencial de escrita autorizada.
5. Depois da EXP-05, avance pelas próximas fases incompletas conforme `PENDENCIAS.md` e cada prompt individual. Preserve o QA visual/físico para a rodada final solicitada pelo usuário. Ao encerrar essa sequência, gere um relatório de pausa com realizado, pendente e próximo prompt de retomada.

Não use reset/clean destrutivo; não baixe ROMs/BIOS proprietárias, não comite dados pessoais e não alegue sucesso de QA ou CI remoto sem execução.
