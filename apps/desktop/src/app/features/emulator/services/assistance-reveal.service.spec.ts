import { beforeEach, describe, expect, it } from 'vitest';
import { AssistanceRevealService } from './assistance-reveal.service';

describe('AssistanceRevealService', () => {
  beforeEach(() => localStorage.clear());

  it('persists only bounded event metadata and deduplicates the same reveal per capture', () => {
    const service = new AssistanceRevealService();
    service.record('rom-hash:3', 'furigana', 'token-2', 1, 'token-selection');
    service.record('rom-hash:3', 'furigana', 'token-2', 1, 'token-selection');
    service.record('rom-hash:3', 'furigana', 'token-3', 1, 'sentence-selection');

    expect(service.events()).toHaveLength(2);
    expect(service.events()[0]?.captureId).toBe('rom-hash:3');
    expect(localStorage.getItem('kotobaboy.study.reveal-history.v1')).not.toContain('猫');
    expect(new AssistanceRevealService().events()[1]?.reason).toBe('sentence-selection');
    expect(new AssistanceRevealService().events()).toHaveLength(2);
  });

  it('rejects invalid and oversized keys and supports deleting persisted history', () => {
    const service = new AssistanceRevealService();
    service.record('', 'translation', 'dialogue', 4, 'immersion-toggle');
    service.record('capture', 'grammar', 'x'.repeat(161), 3, 'level-change');
    expect(service.events()).toEqual([]);

    service.record('capture', 'grammar', 'level-3', 3, 'level-change');
    service.clear();
    expect(service.events()).toEqual([]);
    expect(localStorage.getItem('kotobaboy.study.reveal-history.v1')).toBeNull();
  });
});
