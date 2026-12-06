import { describe, expect, it } from 'vitest';
import type { DialogRecord } from './models/dialog.model';
import { createMobileHistoryPackage } from './mobile-history-export.util';

const dialog: DialogRecord = {
  id: 100,
  gameSha256: 'private-game-hash',
  sessionId: 'private-session-id',
  rawText: 'private-ocr-raw',
  correctedText: '猫がいます。',
  ocrModel: 'private-ocr-model',
  cropSha256: 'private-crop-hash',
  roiX: 0,
  roiY: 0,
  roiWidth: 100,
  roiHeight: 50,
  frameWidth: 160,
  frameHeight: 144,
  frameSequence: 118,
  preprocessing: 'private-preprocessing',
  ocrElapsedMs: 500,
  capturedAt: 1_796_313_600,
  translations: [
    {
      provider: 'private-provider',
      model: 'private-model',
      providerVersion: 'private-version',
      context: 'private-context',
      translatedText: 'Há um gato.',
      createdAt: 1_796_313_600,
    },
  ],
  translationRevisions: [],
};

describe('mobile history transfer', () => {
  it('exports only explicitly selected text and omits game, session, capture and translation data', () => {
    const output = createMobileHistoryPackage(
      [{ rawText: dialog.rawText, correctedText: '猫がいます。' }],
      new Date('2026-12-03T00:00:00.000Z'),
    );
    expect(output).toContain('猫がいます。');
    for (const privateField of [
      'private-game-hash',
      'private-session-id',
      'private-crop-hash',
      'private-ocr-model',
      'private-ocr-raw',
      'private-provider',
      'Há um gato。',
      'gameSha256',
      'sessionId',
      'translations',
    ]) {
      expect(output).not.toContain(privateField);
    }
    expect(JSON.parse(output)).toMatchObject({
      schemaVersion: 1,
      format: 'kotobaboy-mobile-history',
      manifest: { sections: ['history'], includesSelectedText: true },
      entries: [{ text: '猫がいます。' }],
    });
  });

  it('limits the selected entries and text size', () => {
    expect(() =>
      createMobileHistoryPackage(
        Array.from({ length: 501 }, () => ({ rawText: '猫', correctedText: null })),
        new Date(),
      ),
    ).toThrow('500');
    expect(() =>
      createMobileHistoryPackage(
        [{ rawText: '猫'.repeat(10_001), correctedText: null }],
        new Date(),
      ),
    ).toThrow('10.000');
  });
});
