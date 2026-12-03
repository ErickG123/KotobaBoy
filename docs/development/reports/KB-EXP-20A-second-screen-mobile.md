# KB-EXP-20A — Segunda tela e companion mobile

**Status: BLOQUEADO / PARCIAL.** A fase foi auditada sem implementar uma janela ou serviço móvel que o projeto não possui.

## Evidência de bloqueio

- O app atualmente registra uma janela Tauri principal e não possui segundo runtime de janela nem contrato tipado de estado/capture event entre janelas.
- Não há PWA, target Android/iOS ou fluxo de pacote portátil versionado para vocabulário/cartões/revisões. O backup `.kbbackup` da EXP-20 contém o banco inteiro e não é formato seletivo para dispositivo.
- Sincronização por rede/pareamento exigiria autenticação, revogação, proteção de canal, identidade causal de revisões e teste real. Nada disso está implementado; expor a aplicação na LAN seria inseguro.

## Decisão

Não abrir portas, iniciar um segundo core, exportar dados privados por QR ou simular sincronização. Para desbloquear: concluir EXP-20 com pacote seletivo export/import e restore testado; definir plataforma mobile; implementar e testar merge idempotente por IDs de revisão; só então considerar transporte pareado seguro. A janela secundária permanece uma feature independente, com leitura de estado somente e fechamento que não encerre o jogo.

Não houve alteração de código nem QA de múltiplos monitores/dispositivos móveis nesta auditoria. EXP-00 continua com QA manual reservado ao usuário.
