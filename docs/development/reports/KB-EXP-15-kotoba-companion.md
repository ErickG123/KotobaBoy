# KB-EXP-15 — Kotoba Companion

**Status: PARCIAL** — consulta local determinística e histórico local opcional implementados; provider conversacional e QA interativo continuam pendentes.

## Inventário e decisão

- O repositório tinha dicionário local, parser Lindera/IPADIC, catálogo gramatical, histórico de diálogo, retrieval local de afirmações de aventura e tradução local via Ollama. Não existia provider de chat com streaming e política de consentimento.
- Não conectei o texto do jogo a Ollama nem a outro modelo. O Companion anuncia claramente o modo determinístico e usa apenas as APIs locais existentes. A resposta reúne verbetes, padrões gramaticais candidatos, ocorrência aproximada entre até 100 diálogos recentes e notas de contexto limitadas pelo jogo/sessão/diálogo atual.
- As respostas são voláteis na tela quando a persistência opcional está desligada. Com ela habilitada, o histórico local é escopado por perfil/jogo, limitado, exportável e apagável; a ação de adicionar vocabulário continua explícita. A funcionalidade não lê ROM, save, credenciais ou arquivos arbitrários, nem muda aprendizado automaticamente.
- Foi criada uma consulta de diálogos limitada a 100 registros, truncando os campos de texto a 4.001 caracteres. Isso evita carregar o histórico completo só para compor sugestões.

## Requisitos e evidências

| Requisito | Implementação | Evidência |
|---|---|---|
| Painel contextual separado | Página lazy `/companion` com seleção explícita de jogo e diálogo | compilação Angular em `npm run check` e bundle em `npm run build` |
| Sem provider funcional | Estado do produto informa ausência de modelo e apresenta consulta local sem fingir resposta generativa | caminho `ask()` chama somente análise local, dicionário, gramática, histórico limitado e contexto local |
| Fontes navegáveis | Diálogo atual e diálogos de afirmações recuperadas viram links ao histórico; dicionário e gramática abrem seus recursos locais | contratos `CompanionCitation` e links RouterLink na página |
| Antisspoiler/injection | Sem modelo, ferramentas ou execução de comandos; texto de pergunta é limitado a 300 caracteres e retrieval só lê fatos do jogo até o cursor, na sessão em vigor | Tauri `retrieve_story_context` valida hash/cursor/sessão e mantém consulta SQL parametrizada |
| Sugestão requer ação | Termos podem ser adicionados ao vocabulário somente ao clicar no botão | serviço chama `save_vocabulary` após ação explícita |
| Escopo de dados controlado | Seletor de jogo; seleciona diálogo; query limita contexto e corpus recente | `list_recent_dialogs` limita 100 e retorna recortes de texto; `context_bundle` limita 4.000 chars |
| Construção e regressão | `npm run check` passou: arquitetura, formatação, lint, Angular 52/52, Rust fmt/Clippy e workspace Rust 79 passou/3 integrações live opcionais ignoradas. `npm run build` passou Angular production e Tauri Release |

## Limitações e QA pendente

- Não há provider LLM local/remoto para perguntas livres, streaming, cancelamento, timeout/custo/retry ou política de consentimento por provider. O usuário deve interpretar “resposta” como painel de consulta estruturada, não chat semântico.
- O histórico opcional salva apenas mensagens estruturadas do Companion no armazenamento local da WebView; não é uma cópia de backup do banco SQLite. Não há controle de ramo de save nem seleção por cursor histórico independente da sessão corrente.
- O ranking de ocorrências conta diálogos recentes contendo um lema, não todas as ocorrências/tokenizações. O dicionário usa o primeiro verbete e pode apresentar glossas fora do português. As sugestões de gramática são candidatas heurísticas.
- A página não foi submetida a QA visual/manual nem a conversa real com modelo. QA final deve testar mudança de jogo/diálogo, diálogo sem contexto da sessão atual, links de fonte, adição voluntária de vocabulário, limpar conversa, entrada de 300 caracteres e responsividade durante consultas.
- Sem CI remoto, sem upload de dados e sem dependências externas adicionadas.

## Rollback

Não houve migração. Remova a rota `/companion`, o comando Tauri `list_companion_dialogs` e os módulos `features/companion`; `list_recent_dialogs` pode ser removido se não restarem consumidores. O restante do sistema não depende desta tela.

## Revalidação na retomada — 2026-12-03

Após as mudanças de schema v24, `npm run check` passou (182 TypeScript, arquitetura 9/9, Angular 164/164 e workspace Rust) e `npm run build` passou (Angular production e Tauri Release locked). A consulta local continua sem provider generativo: não há endpoint de chat, credencial, stream nem envio de dados. Isso atende ao fallback honesto offline, mas não aos requisitos de conversa livre.

EXP-15 permanece **PARCIAL** até haver provider selecionado/licenciado e política de consentimento, além de persistência/export opcional por perfil e QA manual. Não foi adicionado acesso remoto nem retenção implícita.

## Follow-up — histórico opcional local

A tela agora lista os perfis de estudo e permite habilitar persistência local, inicialmente desligada, por combinação perfil + SHA-256 do jogo. São mantidas no máximo 50 mensagens e 512 KiB por escopo. Desativar a gravação impede mensagens futuras de serem salvas sem apagar o histórico já existente; ações separadas exportam JSON ou apagam o histórico salvo. Leituras validam a estrutura, tamanho, tipo de mensagem e allowlist de rotas de citação antes de renderizar dados persistidos. Nenhum provider ou envio de rede foi adicionado.

Testes unitários do armazenamento cobrem isolamento perfil/jogo, retenção, JSON corrompido, orçamento UTF-8 em bytes e rejeição de rotas fora da allowlist (5/5). `npm run check` passou (arquitetura 186 TypeScript/9 testes, Angular 170/170, lint/formato, Rust fmt/Clippy/workspace; 3 integrações live opcionais ignoradas). `npm run build` passou com Angular production e Tauri Release locked; aviso SCSS do emulador 11,63 KiB/8 KiB permanece.

O histórico contém perguntas e respostas estruturadas locais que podem incluir texto/contexto do jogo. Ele permanece no armazenamento da WebView local, separado por perfil e jogo; exportação é acionada pelo usuário. QA visual/manual de habilitar/desabilitar, troca de perfil/jogo, exportação, exclusão, limites e limpeza de dados do app continua pendente. O provider conversacional permanece ausente. O commit `ccbdd6b` passou `npm run check` (Angular 170/170) e `npm run build`; o seguimento da EXP-13 também executou os mesmos gates com Angular 172/172. EXP-15 continua **PARCIAL**.
