import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { CompanionMobilePage } from './companion-mobile.page';
import { MOBILE_STUDY_STORAGE_KEY } from './utils/mobile-study.util';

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
});
