const MAX_SAVE_SLOT_NAME_CHARACTERS = 40;

export function isValidSaveSlotName(value: string): boolean {
  const name = value.trim();
  const characterCount = Array.from(name).length;
  return (
    characterCount > 0 &&
    characterCount <= MAX_SAVE_SLOT_NAME_CHARACTERS &&
    !/[\u0000-\u001f\u007f-\u009f]/u.test(name)
  );
}
