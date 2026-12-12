# Pendências para retomada — 2026-12-12

Este documento registra o ponto de parada solicitado pelo usuário. O backlog completo e a rastreabilidade por requisito permanecem em [PENDENCIAS.md](PENDENCIAS.md), [MATRIZ-RASTREABILIDADE.md](MATRIZ-RASTREABILIDADE.md) e nos prompts por fase em `prompts/`.

## Trabalho local desta retomada

- EXP-07 recebeu implementação para os modos Manual, Assistido, Imersão, Estudo e JLPT, com alvo N5–N1, preferências isoladas por dispositivo/perfil/jogo e filtragem JLPT baseada somente em rótulos existentes.
- Foram alterados painel e preferências, adicionados utilitário/testes e atualizados os documentos da fase e o roteiro de QA.
- O usuário adiou QA visual/manual para depois da implementação das fases. Ainda devem ser testados no desktop os modos, persistência por escopo, controles de leitura, acessibilidade/teclado e o comportamento com dados sem rótulo JLPT.
- Por solicitação explícita, não executar build ou validações nesta pausa. Portanto, este registro não declara que o estado final do working tree foi validado.

## Pendências para a próxima retomada

1. Ler `AGENTS.md`, conferir `git status` e a publicação deste commit antes de alterar arquivos; preservar trabalho local e remoto.
2. Retomar a primeira fase incompleta do backlog global em `PENDENCIAS.md`, confrontando relatórios com o código e as dependências reais.
3. Continuar a implementação das expansões sem interromper para pedir autorização entre fases. O usuário fará o QA manual consolidado após a implementação.
4. Ao concluir mudanças técnicas de cada fase, executar as validações aplicáveis do repositório, registrar apenas resultados realmente obtidos, atualizar matriz/status/relatório e então fazer commit e push autorizado.
5. Manter áudio audível como evidência distinta de PCM produzido; o usuário confirmou saída audível anteriormente. Os testes de dispositivo, controles e responsividade visual seguem no QA manual final.
6. Ao final, entregar um guia consolidado de uso e QA manual com passos reproduzíveis, incluindo áudio, volume/mute, pausa/retomada, reset, troca/fechamento da ROM, OCR responsivo e os novos modos da EXP-07.

## Limites de evidência

- Nenhuma validação/build foi executada para preparar esta pausa, conforme pedido do usuário.
- A implementação EXP-07 deve ser tratada como pendente de validação técnica e QA manual na retomada.
- O QA manual de desktop/áudio permanece pendente globalmente, mesmo quando testes automatizados ou CI passarem.
- Não marcar fases como concluídas sem satisfazer seus critérios e registrar a evidência correspondente.
