# KB-EXP-04 — Perfis avançados de jogos

**Status: PARCIAL** · Atualizado em 2026-12-02

## Implementado

- Página Perfis de leitura com CRUD local por hash exato de ROM, revisão informativa, plataforma e regiões OCR declarativas em coordenadas nativas.
- Schema JSON v1 limitado a 64 KiB, 32 perfis/ROM e 32 regiões/perfil. Importação confere schema, hash, plataforma, bounds e modo de extração; mostra prévia e exige ação do usuário para salvar. Export contém apenas dados declarativos, sem scripts.
- UI informa explicitamente que leitura de memória e tiles não está disponível porque o runtime declara `memory_domains: Unavailable`. Nenhum offset, hook, ponteiro ou operação de escrita foi introduzido.

## Evidência

- `npm run check`: passou; arquitetura 59 arquivos/9 testes, lint/format, Angular 36/36 e workspace Rust (64 passaram, 3 integrações live ignoradas), rustfmt e Clippy.
- `npm run build`: passou, incluindo as rotas lazy OCR Lab e Perfis de leitura e Tauri Release locked. Aviso de orçamento: SCSS de Emulator em 9,64 KiB frente ao limite de 8 KiB.
- Testes do serviço cobrem armazenamento por SHA, import com hash incorreto, estratégia não suportada e região fora dos limites da plataforma.

## Limites e próximos passos

- Perfis ainda não são aplicados automaticamente no detector/OCR Lab e não há fixture runner, preview de perfil, catálogo comunitário, assinatura, codificação de texto, text hooks, leitura de memória ou reconhecimento de tiles.
- Só estratégia `ocr` pode ser importada. Isso é deliberado até a API nativa de memória/domínios e fixtures suportarem extração segura; não reivindicar suporte universal.
- Ainda falta QA visual e import/export via janela real. O gate de runtime continua parcial.
