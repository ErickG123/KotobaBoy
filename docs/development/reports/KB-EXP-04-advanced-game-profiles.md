# KB-EXP-04 — Perfis avançados de jogos

**Status: PARCIAL** · Atualizado em 2026-12-03

## Implementado

- Página Perfis de leitura com CRUD local por hash exato de ROM, revisão informativa, plataforma e regiões OCR declarativas em coordenadas nativas.
- Schema JSON v1 limitado a 64 KiB, 32 perfis/ROM e 32 regiões/perfil. Importação confere schema, hash, plataforma, bounds e modo de extração; mostra prévia e exige ação do usuário para salvar. Export contém apenas dados declarativos, sem scripts.
- UI informa explicitamente que leitura de memória e tiles não está disponível porque o runtime declara `memory_domains: Unavailable`. Nenhum offset, hook, ponteiro ou operação de escrita foi introduzido.
- OCR Lab consulta perfis locais pelo hash da ROM ativa e exige seleção/aplicação explícitas após importar a imagem. A aplicação confere estratégia OCR, SHA-256, console e proporção da imagem compatível com a resolução nativa (GB/GBC 160×144; GBA 240×160); escalona coordenadas nativas para pixels da imagem.
- Nome e pré-processamento específico de cada região acompanham seleção, preview, execução sequencial do OCR e export JSON. Regiões manuais também recebem nome e modo de pré-processamento atual. A troca manual do pré-processamento altera somente a região selecionada.
- A API pública da feature Game Profiles foi exposta em `features/game-profiles/public-api.ts`; OCR Lab não importa serviço ou modelo privado da feature.

## Evidência

- `npm run check`: passou; arquitetura 59 arquivos/9 testes, lint/format, Angular 36/36 e workspace Rust (64 passaram, 3 integrações live ignoradas), rustfmt e Clippy.
- `npm run build`: passou, incluindo as rotas lazy OCR Lab e Perfis de leitura e Tauri Release locked. Aviso de orçamento: SCSS de Emulator em 9,64 KiB frente ao limite de 8 KiB.
- Testes do serviço cobrem armazenamento por SHA, import com hash incorreto, estratégia não suportada e região fora dos limites da plataforma.
- Testes novos do mapper verificam escala 2× de coordenadas para GB/GBC, preservação de nome/pré-processamento e recusa de hash, console e proporção incompatíveis.

## Retomada de 2026-12-03

Arquivos de implementação: `apps/desktop/src/app/features/game-profiles/public-api.ts`, `apps/desktop/src/app/features/ocr-lab/models/ocr-lab.model.ts`, `ocr-lab.page.html`, `ocr-lab.page.scss`, `ocr-lab.page.ts`, `utils/ocr-lab.util.ts` e `utils/ocr-lab.util.spec.ts`. Documentos atualizados: este relatório, status, acceptance matrix, PENDENCIAS, roteiro de QA e checkpoint de retomada.

Validações executadas após a integração:

- `npm run check` — exit 0: doctor sem requisito ausente; arquitetura 173 arquivos TypeScript; regras de arquitetura 9/9; formatação e lint aprovados; Angular 151/151; rustfmt, Clippy e workspace Rust aprovados (114 testes ativos; 3 integrações live opcionais ignoradas).
- `npm run build` — exit 0: Angular production e `cargo build -p kotobaboy-desktop --release --locked` aprovados. Aviso existente: `emulator.page.scss` 11,16 KiB para orçamento de 8 KiB. O chunk lazy do OCR Lab gerado tem 27,77 kB raw / 7,84 kB transfer.

Não foi executado package/instalação, CI remoto, QA visual na janela Tauri nem avaliação com ROM/captura real. Os testes do mapper usam fixture de contrato construída no teste; não são evidência de um perfil de jogo validado.

## Limites e próximos passos

- Perfis são aplicados manualmente ao OCR Lab, mas não automaticamente ao detector. Não há fixture runner, preview comparativo por perfil, catálogo comunitário, assinatura, codificação de texto, text hooks, leitura de memória ou reconhecimento de tiles.
- Só estratégia `ocr` pode ser importada. Isso é deliberado até a API nativa de memória/domínios e fixtures suportarem extração segura; não reivindicar suporte universal.
- Leitura de memória/tiles permanece bloqueada: `memory_domains: Unavailable`; não há API de snapshot segura nem fixture homebrew com encoding/controles para validar decoder, offsets, terminadores ou layouts de tiles. Não acessar ponteiros/endereços do core.
- Ainda falta QA visual e import/export via janela real, perfil autorizado exercitado com ROM e imagem real, fixture runner e requisitos de memória/tiles. O gate de runtime continua parcial.

## Reversão

Não houve mudança de schema, armazenamento persistente ou contrato Rust/Tauri. Reverter somente os arquivos de integração listados acima remove a aplicação do OCR Lab; perfis existentes permanecem no armazenamento local. As mudanças documentais podem ser revertidas junto com o código.
