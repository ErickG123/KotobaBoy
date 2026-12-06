export type AssistanceKeyboardAction = 'previous-token' | 'next-token';

export function assistanceKeyboardAction(
  event: Pick<KeyboardEvent, 'key' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey'>,
): AssistanceKeyboardAction | null {
  if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return null;
  if (event.key === 'ArrowLeft') return 'previous-token';
  if (event.key === 'ArrowRight') return 'next-token';
  return null;
}
