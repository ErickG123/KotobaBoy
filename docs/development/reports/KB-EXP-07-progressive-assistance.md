# KB-EXP-07 — Assistência progressiva

**Status:** PARCIAL
**Data:** 2026-12-03

## Implementado

- Preferência local e persistente de nível 0–4 no seletor do painel de estudo.
- Nível 0 mostra o texto original e não renderiza furigana, detalhes de vocabulário ou saída de tradução; o comportamento foi coberto por teste Angular mesmo com um resultado de tradução presente no estado do componente.
- Nível 1 revela leitura apenas do token selecionado. Nível 2 mostra tokens e leituras; nível 3 acrescenta dicas gramaticais; nível 4 libera controles e resultado de tradução/contexto.
- Leitura só aparece quando o analisador fornece reading; conteúdo desconhecido permanece ausente. OCR base e correção continuam separados.

## Evidência

- `npm test -- --watch=false`: PASS, 39 testes; o teste novo valida ausência de furigana/detalhes/tradução no nível zero.
- `npm run check`: PASS — arquitetura 67 arquivos/9 testes; Angular 39/39; Rust 69 passaram e 3 integrações locais opcionais foram ignoradas; lint, formatação, rustfmt e Clippy passaram.
- `npm run build`: PASS — Angular production e Tauri Release locked. Aviso existente em `emulator.page.scss`: 9,64 KiB/8 KiB.
- A UI foi validada por build de template e teste de componente; inspeção visual/manual segue para QA final.

## Pendências

Não há modos completos manual/assistido/imersão/estudo/JLPT, escolha por perfil/jogo, controles de fonte japonesa, eventos de revelação deduplicados, reversão de eventos, ajuda por palavra/frase, furigana selecionável por faixa ou adaptação apoiada em conhecimento da EXP-08. A UI ainda aguarda inspeção visual e QA manual ao final.

## Recuperação

O nível é salvo em `localStorage` sob a chave versionada `kotobaboy.study.assistance-level.v1`. Limpar a preferência restaura o nível 0; o texto OCR e o resultado do emulador não são alterados pelo nível.
