# Prompt de retomada — expansões KotobaBoy

Copie o texto a seguir para uma nova conversa Codex aberta na raiz do repositório.

---

Continue o plano completo de expansão do KotobaBoy descrito em `docs/roadmap/expansao/`, sem interromper entre as fases para pedir autorização. O usuário autorizou a implementação das fases, validações aplicáveis e commits/pushes após cada fase. O usuário fará o QA manual consolidado depois da implementação; não pare para solicitar que ele teste uma fase intermediária.

## Estado de retomada

1. Leia `AGENTS.md` e instruções locais; confira branch, `git status`, commit atual e remote antes de editar. Preserve todas as alterações locais e remotas.
2. Leia `docs/roadmap/expansao/PENDENCIAS-RETOMADA-2026-12-12.md`, o backlog completo `PENDENCIAS.md`, a matriz, status, acceptance matrix e relatório da primeira fase realmente incompleta.
3. A EXP-07 recebeu alterações locais para modos Manual/Assistido/Imersão/Estudo/JLPT e alvo N5–N1. Na pausa, o usuário dispensou build e validações. Não trate essas alterações como validadas; confira o Git e valide-as quando retomar.
4. O usuário confirmou anteriormente que ouviu áudio no desktop. Isso não encerra o QA manual restante de controles, dispositivo, responsividade e troca/fechamento de ROM.

## Execução

- Continue pela primeira fase incompleta real, não pelo número mais alto nem por uma suposição do backlog. Audite o código antes de concluir que algo falta.
- Implemente as fases em sequência conforme dependências e gates do plano. Não interrompa para autorização entre fases e não solicite QA intermediário; registre itens que dependem do usuário para o pacote final de QA.
- Preserve a arquitetura, privacidade e regras de áudio/OCR de `AGENTS.md`. Não use ROMs comerciais nem BIOS proprietárias.
- Para cada fase: faça mudanças incrementais, adicione/atualize testes quando aplicável, execute as validações aplicáveis, atualize relatório, matriz, status e pendências com evidências verdadeiras; depois faça commit e push para o GitHub. Não faça push forçado nem descarte alterações.
- Se um comando falhar, investigue e corrija quando estiver no escopo. Não declare sucesso sem resultado observado. Registre limitações ambientais e QA manual pendente, mas continue as demais tarefas independentes.
- Ao terminar as expansões, atualize o guia `docs/qa/KotobaBoy-uso-e-roteiro-de-QA.md` com um roteiro consolidado de uso/QA manual para o usuário, cobrindo áudio, volume/mute, pausa/retomada, reset, troca/fechamento de ROM, OCR responsivo e modos de estudo.

## Condição de conclusão

Conclua quando as fases de implementação autorizadas estiverem processadas, documentação e rastreabilidade estiverem atualizadas, commits/pushes tiverem sido feitos e o roteiro final de QA estiver pronto. Mantenha explicitamente PARCIAL qualquer critério que ainda dependa do teste manual do usuário; entregue os passos e a evidência que ele deverá observar.

---
