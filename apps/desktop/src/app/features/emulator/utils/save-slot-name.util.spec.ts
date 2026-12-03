import { describe, expect, it } from 'vitest';
import { isValidSaveSlotName } from './save-slot-name.util';

describe('isValidSaveSlotName', () => {
  it('accepts names after trimming and counts Unicode code points', () => {
    expect(isValidSaveSlotName('  Meu progresso  ')).toBe(true);
    expect(isValidSaveSlotName('日'.repeat(40))).toBe(true);
    expect(isValidSaveSlotName('日'.repeat(41))).toBe(false);
  });

  it('rejects empty and control-character names', () => {
    expect(isValidSaveSlotName('  ')).toBe(false);
    expect(isValidSaveSlotName('Capítulo\n1')).toBe(false);
    expect(isValidSaveSlotName('Capítulo\u0085')).toBe(false);
  });
});
