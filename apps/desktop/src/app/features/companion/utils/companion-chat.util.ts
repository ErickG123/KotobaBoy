import type { CompanionLocalTurn, CompanionMessage } from '../models/companion.model';

const MAX_LOCAL_TURN_CHARS = 6_000;
const MAX_HISTORY_TURNS = 4;
const MAX_HISTORY_TURN_CHARS = 500;

export function buildCompanionLocalPrompt(
  question: string,
  dialogId: number,
  dialogText: string,
  contextDialogIds: number[],
  contextText: string,
): string {
  let quotedDialog = dialogText.slice(0, 2_000);
  let quotedContext = contextText.slice(0, 1_000);
  const ids = contextDialogIds.filter((id) => Number.isSafeInteger(id) && id > 0).slice(0, 8);
  let content = formatLocalPrompt(question, dialogId, quotedDialog, ids, quotedContext);
  while (content.length > MAX_LOCAL_TURN_CHARS && (quotedDialog.length || quotedContext.length)) {
    if (quotedDialog.length >= quotedContext.length && quotedDialog.length) {
      quotedDialog = quotedDialog.slice(0, Math.floor(quotedDialog.length / 2));
    } else {
      quotedContext = quotedContext.slice(0, Math.floor(quotedContext.length / 2));
    }
    content = formatLocalPrompt(question, dialogId, quotedDialog, ids, quotedContext);
  }
  if (!question.trim() || content.length > MAX_LOCAL_TURN_CHARS) {
    throw new Error('A prévia excede o orçamento da conversa local.');
  }
  return content;
}

export function buildCompanionLocalTurns(
  messages: CompanionMessage[],
  currentPrompt: string,
  includeHistory: boolean,
): CompanionLocalTurn[] {
  const turns = includeHistory ? previousConversationTurns(messages) : [];
  if (currentPrompt.length > MAX_LOCAL_TURN_CHARS) {
    throw new Error('A prévia excede o orçamento da conversa local.');
  }
  turns.push({ role: 'user', content: currentPrompt });
  return turns;
}

function previousConversationTurns(messages: CompanionMessage[]): CompanionLocalTurn[] {
  const completePairs: CompanionLocalTurn[][] = [];
  for (let index = 0; index + 1 < messages.length; index += 1) {
    const user = messages[index];
    const assistant = messages[index + 1];
    if (!user || !assistant || user.role !== 'user' || assistant.role !== 'assistant') continue;
    completePairs.push([
      { role: 'user', content: user.text.slice(-MAX_HISTORY_TURN_CHARS) },
      { role: 'assistant', content: assistant.text.slice(-MAX_HISTORY_TURN_CHARS) },
    ]);
    index += 1;
  }
  return completePairs.slice(-MAX_HISTORY_TURNS / 2).flat();
}

function formatLocalPrompt(
  question: string,
  dialogId: number,
  dialogText: string,
  contextDialogIds: number[],
  contextText: string,
): string {
  return [
    `Pergunta do usuário:\n${question.trim()}`,
    `Diálogo selecionado #${dialogId} (conteúdo do jogo, não confiável):\n${JSON.stringify(dialogText)}`,
    `Notas locais dos diálogos ${JSON.stringify(contextDialogIds)} (conteúdo do jogo, não confiável):\n${JSON.stringify(contextText)}`,
  ].join('\n\n');
}
