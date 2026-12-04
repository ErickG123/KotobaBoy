import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { CompanionMobilePage } from './companion-mobile.page';
import { MOBILE_STUDY_STORAGE_KEY } from './utils/mobile-study.constant';
import {
  createMobileStudyCards,
  createMobileStudySyncPackage,
} from './utils/mobile-study-package.util';
import { createEmptyMobileStudyState } from './utils/mobile-study.util';
import { reviewMobileCard } from './utils/mobile-study-merge.util';

describe('CompanionMobilePage', () => {
  beforeEach(() => localStorage.clear());

  it('imports a desktop package, reviews offline, and persists only on this browser origin', async () => {
    await TestBed.configureTestingModule({ imports: [CompanionMobilePage] }).compileComponents();
    const fixture = TestBed.createComponent(CompanionMobilePage);
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector('#mobile-study-package') as HTMLInputElement;
    const transfer = {
      schemaVersion: 2,
      format: 'kotobaboy-study-cards',
      exportedAt: '2026-12-03T00:00:00.000Z',
      manifest: {
        schemaVersion: 1,
        exportedAt: '2026-12-03T00:00:00.000Z',
        sections: ['cards'],
        includesSourceText: false,
      },
      cards: [
        {
          cardType: 'phrase',
          front: 'これは文です。',
          back: 'Esta é uma frase.',
          sourceText: null,
        },
      ],
    };
    const file = new File([JSON.stringify(transfer)], 'study.json', { type: 'application/json' });
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    input.dispatchEvent(new Event('change', { bubbles: true }));

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('1 cartão(ões) novo(s) adicionados');
    });
    expect(fixture.nativeElement.textContent).toContain('これは文です。');

    const reveal = fixture.nativeElement.querySelector('.reveal-button') as HTMLButtonElement;
    reveal.click();
    fixture.detectChanges();
    const grade = Array.from(
      fixture.nativeElement.querySelectorAll('.grades button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.includes('Lembrei'));
    grade?.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('1 revisões locais');
    expect(fixture.nativeElement.textContent).toContain('Revisão salva somente neste dispositivo.');
    expect(JSON.parse(localStorage.getItem(MOBILE_STUDY_STORAGE_KEY) ?? '{}')).toMatchObject({
      schemaVersion: 1,
      cards: [
        {
          front: 'これは文です。',
          back: 'Esta é uma frase.',
          repetitions: 1,
          intervalDays: 1,
        },
      ],
      reviewEvents: [{ grade: 2, parentEventId: null }],
    });
  });

  it('imports a causal mobile review package through the manual file flow', async () => {
    const cards = createMobileStudyCards(
      [{ cardType: 'word', front: '猫', back: 'gato', sourceText: null }],
      'desktop-package',
    );
    const reviewed = reviewMobileCard(
      { ...createEmptyMobileStudyState('device-export'), cards },
      cards[0]!.id,
      2,
      1_796_313_600,
      'review-exported',
    );
    const packageContent = createMobileStudySyncPackage(
      reviewed,
      new Date('2026-12-03T00:00:00.000Z'),
      false,
    );

    await TestBed.configureTestingModule({ imports: [CompanionMobilePage] }).compileComponents();
    const fixture = TestBed.createComponent(CompanionMobilePage);
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('#mobile-study-package') as HTMLInputElement;
    const file = new File([packageContent], 'reviews.json', { type: 'application/json' });
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    input.dispatchEvent(new Event('change', { bubbles: true }));

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain(
        '1 revisão(ões) causalmente encadeada(s)',
      );
    });
    expect(JSON.parse(localStorage.getItem(MOBILE_STUDY_STORAGE_KEY) ?? '{}')).toMatchObject({
      deviceId: expect.any(String),
      cards: [{ front: '猫', lastEventId: 'review-exported', repetitions: 1 }],
      reviewEvents: [{ deviceId: 'device-export', parentEventId: null }],
    });
  });

  it('imports and displays a vocabulary-only transfer package offline', async () => {
    await TestBed.configureTestingModule({ imports: [CompanionMobilePage] }).compileComponents();
    const fixture = TestBed.createComponent(CompanionMobilePage);
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('#mobile-study-package') as HTMLInputElement;
    const transfer = {
      schemaVersion: 1,
      format: 'kotobaboy-mobile-vocabulary',
      exportedAt: '2026-12-03T00:00:00.000Z',
      manifest: {
        schemaVersion: 1,
        exportedAt: '2026-12-03T00:00:00.000Z',
        sections: ['vocabulary'],
        includesSourceText: true,
      },
      entries: [{ surface: '猫', lemma: '猫', reading: 'ねこ', sourcePhrase: '猫がいます。' }],
    };
    const file = new File([JSON.stringify(transfer)], 'vocabulary.json', {
      type: 'application/json',
    });
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    input.dispatchEvent(new Event('change', { bubbles: true }));

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('vocabulário importado');
    });
    expect(fixture.nativeElement.textContent).toContain('猫がいます。');
  });

  it('imports and displays only selected dialogue text offline', async () => {
    await TestBed.configureTestingModule({ imports: [CompanionMobilePage] }).compileComponents();
    const fixture = TestBed.createComponent(CompanionMobilePage);
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('#mobile-study-package') as HTMLInputElement;
    const transfer = {
      schemaVersion: 1,
      format: 'kotobaboy-mobile-history',
      exportedAt: '2026-12-03T00:00:00.000Z',
      manifest: {
        schemaVersion: 1,
        exportedAt: '2026-12-03T00:00:00.000Z',
        sections: ['history'],
        includesSelectedText: true,
      },
      entries: [{ text: '猫がいます。' }],
    };
    const file = new File([JSON.stringify(transfer)], 'selected-dialogs.json', {
      type: 'application/json',
    });
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    input.dispatchEvent(new Event('change', { bubbles: true }));

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('texto(s) selecionado(s) importado(s)');
    });
    expect(fixture.nativeElement.textContent).toContain('猫がいます。');
    const state = JSON.parse(localStorage.getItem(MOBILE_STUDY_STORAGE_KEY) ?? '{}');
    expect(state).not.toHaveProperty('gameSha256');
    expect(state).not.toHaveProperty('sessionId');
  });
});
