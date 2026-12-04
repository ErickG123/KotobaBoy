import { describe, expect, it } from 'vitest';
import { quoteCsvField } from './csv-field.util';

describe('quoteCsvField', () => {
  it('quotes empty, ordinary, and Japanese text fields', () => {
    expect(quoteCsvField('')).toBe('""');
    expect(quoteCsvField('plain text')).toBe('"plain text"');
    expect(quoteCsvField('猫,ねこ')).toBe('"猫,ねこ"');
  });

  it('escapes quotes without changing line breaks or Unicode', () => {
    expect(quoteCsvField('「王様」 says "hello"\r\n猫')).toBe('"「王様」 says ""hello""\r\n猫"');
  });
});
