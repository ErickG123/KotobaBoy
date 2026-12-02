# Pendências de execução — KotobaBoy 2.0

Atualizado em 2026-12-02. Este arquivo registra o que ainda não foi concluído ou comprovado; requisitos marcados como não auditados não devem ser interpretados como capacidades ausentes.

## Gate atual: EXP-00 — runtime

**Status: PARCIAL.** O código agora tem uma saída nativa CPAL, ring buffer SPSC limitado, conversão/resampling para a taxa padrão do dispositivo e comandos tipados de volume/mute. O build Rust do workspace passou após essa integração. Os testes finais, build desktop, execução com dispositivo de áudio e atualização da evidência ainda precisam ser concluídos antes de considerar a fase encerrada.

### Itens que faltam validar

- [ ] Executar o aplicativo desktop com ROM homebrew autorizada e confirmar som audível em dispositivo real.
- [ ] Confirmar no painel de Configurações o dispositivo, estado do stream, taxa/canais de saída, contadores de callbacks, underruns, descartes e ocupação da fila.
- [ ] Testar volume, mute, pause/resume, reset, load state, troca de ROM e encerramento.
- [ ] Confirmar que ausência ou desconexão do dispositivo não impede a emulação e que o diagnóstico mostra o erro real.
- [ ] Solicitar OCR real durante o jogo no desktop e verificar visualmente resposta da interface, vídeo, controles e áudio durante a inferência.
- [ ] Trocar/reabrir ROM ou resetar enquanto OCR está ativo; confirmar que resultados obsoletos não aparecem na nova sessão.
- [ ] Executar sessão prolongada de ao menos 15 minutos com emulação, áudio e mais de uma solicitação OCR; observar fila, memória e encerramento do worker.
- [ ] Repetir a inspeção visual do desktop. O canal Computer Use falhou ao conectar ao pipe nativo e não forneceu evidência visual.
- [ ] Coletar baseline comparável e final, nas mesmas condições, de FPS, frame time, CPU/RSS e OCR cold/warm. Há medições concorrentes anteriores, mas não um par antes/depois.
- [ ] Rodar validação remota do GitHub Actions depois do push; a execução local não comprova CI remoto.

As métricas PCM do core, os testes de runtime e a existência de callbacks não provam por si só que o usuário ouve som. A confirmação auditiva ainda é necessária.

## Fases ainda não iniciadas

O pacote completo, os critérios detalhados e as matrizes estão em [README.md](README.md), [MATRIZ-RASTREABILIDADE.md](MATRIZ-RASTREABILIDADE.md) e `prompts/`. EXP-01 e fases posteriores dependem da aprovação do gate EXP-00; não comece trabalho dependente antes de resolver o gate e avisar o usuário.

| Fase | Área principal | Status |
|---|---|---|
| EXP-01 | Experiência de emulação: rewind, velocidade, save/resume, gamepad e vídeo | Não iniciada; gate EXP-00 |
| EXP-01A | Gravação e cheats | Não iniciada; gate EXP-00 |
| EXP-02 | Detecção de diálogo | Não iniciada; gate EXP-00 |
| EXP-03 | OCR Lab, providers, qualidade e perfis de texto | Não iniciada; gate EXP-00 |
| EXP-04 | Perfis avançados de jogos | Não iniciada; gate EXP-00 |
| EXP-05 | Memória de tradução e glossários | Não iniciada; gate EXP-00 |
| EXP-06 | Contexto e conhecimento por jogo | Não iniciada; gate EXP-00 |
| EXP-07 | Assistência progressiva | Não iniciada; gate EXP-00 |
| EXP-08 | Mecanismo de conhecimento e progresso | Não iniciada; gate EXP-00 |
| EXP-09 | Gramática avançada | Não iniciada; gate EXP-00 |
| EXP-10 | Overlay de tradução | Não iniciada; gate EXP-00 |
| EXP-11 | Áudio japonês e listening | Não iniciada; gate EXP-00 |
| EXP-12 | Exercícios interativos e flashcards | Não iniciada; gate EXP-00 |
| EXP-12A | Escrita manual de kanji | Não iniciada; gate EXP-00 |
| EXP-13 | Timeline de aventura | Não iniciada; gate EXP-00 |
| EXP-14 | Dificuldade e recomendações | Não iniciada; gate EXP-00 |
| EXP-15 | Kotoba Companion | Não iniciada; gate EXP-00 |
| EXP-16 | Ferramentas de desenvolvimento | Não iniciada; gate EXP-00 |
| EXP-17 | Gerenciador de componentes | Não iniciada; gate EXP-00 |
| EXP-18 | Sistema de extensões | Não iniciada; gate EXP-00 |
| EXP-19 | Analytics e estatísticas | Não iniciada; gate EXP-00 |
| EXP-20 | Backup e portabilidade | Não iniciada; gate EXP-00 |
| EXP-20A | Second screen e companion mobile | Não iniciada; gate EXP-00 |
| EXP-21 | Content Source API | Não iniciada; gate EXP-00 |
| EXP-21A | Fontes de leitura | Não iniciada; gate EXP-00 |
| EXP-21B | Adaptador SNES | Não iniciada; gate EXP-00 |
| EXP-21C | Adaptador NDS | Não iniciada; gate EXP-00 |
| EXP-22 | Garantia de qualidade | Não iniciada; gate EXP-00 |
| EXP-23 | Release 2.0 | Não iniciada; gate EXP-00 |

Para cada fase, audite primeiro o código existente. A matriz tem grupos de capacidades e precisa ser atualizada com evidência por requisito; não implemente uma capacidade apenas porque aparece no prompt.

## Evidência técnica já disponível para EXP-00

- OCR Manga OCR real cold/warm executado durante avanço do core, com input responsivo e sem bloqueio do loop; existe uma execução sob carga que ultrapassou 90 segundos e deve permanecer registrada.
- A geração de PCM não silencioso pelo mGBA foi comprovada por fixture homebrew e CTest anterior.
- O comando Angular `npm test -- --watch=false` passou 21/21 antes da troca do transporte Web Audio por CPAL; deve ser reexecutado agora.
- `cargo check --workspace --locked` passou após a criação do crate `audio-engine`; testes, Clippy, build Tauri e teste live devem ser repetidos depois das últimas alterações.
- A saída CPAL e seus callbacks ainda não foram confirmados auditivamente no desktop.
- O relatório técnico está em [KB-EXP-00-runtime-stabilization.md](../../development/reports/KB-EXP-00-runtime-stabilization.md); atualize-o com os resultados desta versão antes de encerrar a fase.

## Atualização ao interromper o trabalho

O usuário pediu para parar novos ajustes e publicar o estado atual, deixando a continuação para depois. Resultado do que já foi executado nesta sessão:

- `cargo check --workspace --locked`: PASS.
- `cargo test --workspace --locked`: PASS; 44 testes passaram e 3 integrações opcionais foram ignoradas.
- `cargo test -p audio-engine --locked`: PASS; 3/3.
- `cargo fmt --all -- --check`: PASS.
- `npm test -- --watch=false`: PASS; 21/21.
- `npm run lint`: PASS.
- `npm run check:architecture`: PASS; 33 arquivos TypeScript.
- `npm run test:architecture`: PASS; 9/9.
- `cargo clippy --workspace --all-targets --locked -- -D warnings`: FAIL; aponta `chunks_exact` com tamanho constante em `crates/audio-engine/src/lib.rs`. Correção deixada para a retomada, conforme pedido de parar ajustes.
- `npm run format:check`: FAIL; aponta apenas `apps/desktop/src/app/features/settings/settings.page.html`. Correção de formatação deixada para a retomada.
- `npm run build`: bundle Angular de produção foi gerado com sucesso; build Tauri Release foi interrompido a pedido antes de concluir. Não declarar build desktop aprovado.
- O teste live Manga OCR/emulação ainda não foi repetido após substituir Web Audio/IPC pela saída CPAL. As métricas live anteriores descrevem a implementação anterior e não servem como evidência do callback CPAL.
- Execução manual/auditiva no dispositivo, desconexão/reconexão do dispositivo, interação visual durante OCR e sessão prolongada continuam pendentes.

O código CPAL e os testes unitários já executados foram incluídos no estado a publicar, mas EXP-00 permanece **PARCIAL** até os itens acima serem retomados e o gate manual ser confirmado. Nenhuma fase posterior foi iniciada.

