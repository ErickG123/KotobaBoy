import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { TauriBridgeService } from '../../core/services/tauri-bridge.service';
import { JapaneseTtsService } from '../emulator/public-api';
import { ReadingSourcesPage } from './reading-sources.page';
import { ReadingSourceService } from './services/reading-source.service';

describe('ReadingSourcesPage', () => {
  it('creates a reader card with an explicit, optional source sentence', async () => {
    const calls: Array<{ command: string; args: unknown }> = [];
    const speak = vi.fn(async () => undefined);
    await TestBed.configureTestingModule({
      imports: [ReadingSourcesPage],
      providers: [
        {
          provide: TauriBridgeService,
          useValue: {
            isDesktop: true,
            invoke: async (command: string, args: unknown) => {
              calls.push({ command, args });
              if (command === 'list_learner_profiles')
                return [{ id: 'reader-one', name: 'Reader', createdAt: 1 }];
              if (command === 'analyze_japanese')
                return [
                  {
                    surface: '日本語',
                    lemma: '日本語',
                    reading: 'にほんご',
                    partOfSpeech: '名詞',
                    startUtf16: 3,
                    endUtf16: 6,
                    grammarHints: [],
                  },
                ];
              if (command === 'analyze_japanese_grammar') return { matches: [] };
              if (command === 'local_ollama_models') return ['local-model'];
              if (command === 'translate_locally')
                return {
                  text: 'Tradução local',
                  model: 'local-model',
                  provider: 'Ollama local',
                  providerVersion: 'test',
                  context: '',
                  uncertain: false,
                };
              if (command === 'cancel_translation') return true;
              return command === 'save_study_card' ? 1 : [];
            },
          },
        },
        {
          provide: JapaneseTtsService,
          useValue: {
            voices: signal([{ id: 'local-ja', name: 'Japanese', language: 'ja-JP', local: true }]),
            playback: signal({
              status: 'idle',
              provider: 'system-speech',
              message: '',
              voiceId: null,
            }),
            mixerPreferences: signal({ ttsVolume: 0.7, duckGame: false, duckRatio: 0.4 }),
            speak,
            cancel: vi.fn(),
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(ReadingSourcesPage);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(
        (fixture.nativeElement.querySelector('#capture-profile') as HTMLSelectElement).value,
      ).toBe('reader-one');
    });
    const text = fixture.nativeElement.querySelector('#source-text') as HTMLTextAreaElement;
    text.value = 'これは日本語の文です。';
    text.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('button.kb-btn-primary') as HTMLButtonElement).click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('にほんご');
    });
    expect(calls.some((call) => call.command === 'local_ollama_models')).toBe(false);
    const translationOptIn = fixture.nativeElement.querySelector(
      '#reader-translation-opt-in',
    ) as HTMLInputElement;
    translationOptIn.checked = true;
    translationOptIn.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('#reader-translation-model')).not.toBeNull();
    });
    const translateButton = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.includes('Traduzir sentença'));
    translateButton?.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Tradução local');
    });
    expect(calls.find((call) => call.command === 'translate_locally')?.args).toMatchObject({
      text: 'これは日本語の文です。',
      model: 'local-model',
      includeContext: false,
      includeGlossary: false,
      includeStoryContext: false,
    });
    const speakButton = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.includes('Ouvir token'));
    speakButton?.click();
    await vi.waitFor(() =>
      expect(speak).toHaveBeenCalledWith({
        text: '日本語',
        voiceId: 'local-ja',
        rate: 0.85,
        volume: 0.7,
        repeatCount: 1,
        repeatDelayMs: 0,
      }),
    );

    const prepare = (): void => {
      const button = Array.from(
        fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
      ).find((candidate) => candidate.textContent?.includes('Preparar cartão'));
      button?.click();
      fixture.detectChanges();
    };
    const save = async (back: string, includeSource: boolean): Promise<void> => {
      prepare();
      const backInput = fixture.nativeElement.querySelector(
        '#reader-card-back',
      ) as HTMLTextAreaElement;
      backInput.value = back;
      backInput.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();
      const checkbox = fixture.nativeElement.querySelector(
        '.card-source-option input',
      ) as HTMLInputElement;
      expect(checkbox.checked).toBe(false);
      if (includeSource) {
        checkbox.checked = true;
        checkbox.dispatchEvent(new Event('change', { bubbles: true }));
        fixture.detectChanges();
        expect(
          (fixture.nativeElement.querySelector('#reader-card-source') as HTMLTextAreaElement).value,
        ).toBe('これは日本語の文です。');
      }
      const saveButton = Array.from(
        fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
      ).find((button) => button.textContent?.includes('Salvar no caderno'));
      saveButton?.click();
      await vi.waitFor(() =>
        expect(calls.filter((call) => call.command === 'save_study_card')).toHaveLength(
          includeSource ? 2 : 1,
        ),
      );
    };

    await save('Japanese language', false);
    await save('Japanese language', true);
    const cardCalls = calls.filter((call) => call.command === 'save_study_card');
    expect(
      cardCalls.map((call) => {
        const card = (
          call.args as {
            card: {
              profileId: string;
              front: string;
              back: string;
              sourceText: string | null;
              gameSha256: string | null;
              dialogId: number | null;
            };
          }
        ).card;
        return {
          profileId: card.profileId,
          front: card.front,
          back: card.back,
          sourceText: card.sourceText,
          gameSha256: card.gameSha256,
          dialogId: card.dialogId,
        };
      }),
    ).toEqual([
      {
        profileId: 'reader-one',
        front: '日本語',
        back: 'Japanese language',
        sourceText: null,
        gameSha256: null,
        dialogId: null,
      },
      {
        profileId: 'reader-one',
        front: '日本語',
        back: 'Japanese language',
        sourceText: 'これは日本語の文です。',
        gameSha256: null,
        dialogId: null,
      },
    ]);
    fixture.destroy();
  });

  it('restores the saved page, direction, and zoom for a profile and image edition', async () => {
    const commands: string[] = [];
    await TestBed.configureTestingModule({
      imports: [ReadingSourcesPage],
      providers: [
        {
          provide: TauriBridgeService,
          useValue: {
            isDesktop: true,
            invoke: async (command: string) => {
              commands.push(command);
              if (command === 'list_learner_profiles')
                return [{ id: 'reader-one', name: 'Reader', createdAt: 1 }];
              if (command === 'get_reading_position')
                return {
                  profileId: 'reader-one',
                  editionHash: 'c'.repeat(64),
                  pageIndex: 1,
                  direction: 'ltr',
                  zoomPercent: 150,
                  updatedAt: 2,
                };
              if (command === 'recognize_crop') return { text: 'second page', elapsedMs: 4 };
              return [];
            },
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(ReadingSourcesPage);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(
        (fixture.nativeElement.querySelector('#capture-profile') as HTMLSelectElement).value,
      ).toBe('reader-one');
    });
    const input = fixture.nativeElement.querySelector('#source-image') as HTMLInputElement;
    const page = (width: number, name: string): File => {
      const bytes = new Uint8Array(24);
      bytes.set([137, 80, 78, 71, 13, 10, 26, 10]);
      new DataView(bytes.buffer).setUint32(16, width, false);
      new DataView(bytes.buffer).setUint32(20, 10, false);
      return new File([bytes], name, { type: 'image/png' });
    };
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [page(100, 'page1.png'), page(101, 'page2.png')],
    });
    input.dispatchEvent(new Event('change'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.image-stage')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('.page-navigation span')?.textContent).toContain(
        '2 / 2',
      );
    });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(
        (fixture.nativeElement.querySelector('#reading-direction') as HTMLSelectElement).value,
      ).toBe('ltr');
      expect(fixture.nativeElement.textContent).toContain('150%');
      expect(
        (fixture.nativeElement.querySelector('#source-text') as HTMLTextAreaElement).value,
      ).toBe('second page');
    });

    expect(commands).toContain('get_reading_position');
    expect(commands).toContain('recognize_crop');
    fixture.destroy();
  });

  it('keeps a bounded set of local PNG pages navigable and OCRs the selected page on request', async () => {
    const commands: string[] = [];
    await TestBed.configureTestingModule({
      imports: [ReadingSourcesPage],
      providers: [
        {
          provide: TauriBridgeService,
          useValue: {
            isDesktop: true,
            invoke: async (command: string) => {
              commands.push(command);
              return command === 'recognize_crop' ? { text: '日本語', elapsedMs: 12 } : [];
            },
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(ReadingSourcesPage);
    fixture.detectChanges();
    const png = (name: string) => {
      const bytes = new Uint8Array(24);
      bytes.set([137, 80, 78, 71, 13, 10, 26, 10]);
      new DataView(bytes.buffer).setUint32(16, 2, false);
      new DataView(bytes.buffer).setUint32(20, 2, false);
      return new File([bytes], name, { type: 'image/png' });
    };
    const input = fixture.nativeElement.querySelector('#source-image') as HTMLInputElement;
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [png('page-2.png'), png('page-1.png')],
    });
    input.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 20));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('1 / 2');
    expect(fixture.nativeElement.querySelector('.page-reader img').alt).toContain('page-1.png');
    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    ) as HTMLButtonElement[];
    buttons.find((button) => button.textContent?.includes('Próxima página'))?.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('2 / 2');
    expect(fixture.nativeElement.querySelector('.page-reader img').alt).toContain('page-2.png');
    const pageReader = fixture.nativeElement.querySelector('.page-reader') as HTMLElement;
    pageReader.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('1 / 2');
    const direction = fixture.nativeElement.querySelector(
      '#reading-direction',
    ) as HTMLSelectElement;
    direction.value = 'ltr';
    direction.dispatchEvent(new Event('change', { bubbles: true }));
    pageReader.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('2 / 2');
    buttons.find((button) => button.textContent?.includes('Aumentar zoom'))?.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('125%');
    buttons.find((button) => button.textContent?.includes('Ajustar à largura'))?.click();
    fixture.detectChanges();
    buttons.find((button) => button.textContent?.includes('Reconhecer página atual'))?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(commands.filter((command) => command === 'recognize_crop')).toHaveLength(2);
    expect(fixture.nativeElement.querySelector('#source-text').value).toBe('日本語');

    Object.defineProperty(input, 'files', {
      configurable: true,
      value: Array.from({ length: 51 }, (_, index) => new File([], `page${index}.png`)),
    });
    input.dispatchEvent(new Event('change'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(
      'no máximo 50 páginas',
    );
    fixture.destroy();
  });

  it('does not start OCR when the page closes while a PNG is being read', async () => {
    let finishRead: ((bytes: ArrayBuffer) => void) | undefined;
    const pendingRead = new Promise<ArrayBuffer>((resolve) => {
      finishRead = resolve;
    });
    const commands: string[] = [];
    await TestBed.configureTestingModule({
      imports: [ReadingSourcesPage],
      providers: [
        {
          provide: TauriBridgeService,
          useValue: {
            isDesktop: true,
            invoke: async (command: string) => {
              commands.push(command);
              return { text: '明日' };
            },
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(ReadingSourcesPage);
    fixture.detectChanges();
    const file = new File([new ArrayBuffer(24)], 'reading.png', { type: 'image/png' });
    vi.spyOn(file, 'arrayBuffer').mockReturnValue(pendingRead);
    const input = fixture.nativeElement.querySelector('#source-image') as HTMLInputElement;
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    input.dispatchEvent(new Event('change'));
    fixture.destroy();

    const bytes = new ArrayBuffer(24);
    const png = new Uint8Array(bytes);
    png.set([137, 80, 78, 71, 13, 10, 26, 10]);
    const dimensions = new DataView(bytes);
    dimensions.setUint32(16, 2, false);
    dimensions.setUint32(20, 2, false);
    finishRead?.(bytes);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(commands).not.toContain('recognize_crop');
  });

  it('recognizes a user-selected image region and supports pointer selection', async () => {
    const commands: string[] = [];
    const crop = vi
      .spyOn(ReadingSourceService.prototype, 'cropPng')
      .mockResolvedValue(new Uint8Array([1, 2, 3]));
    await TestBed.configureTestingModule({
      imports: [ReadingSourcesPage],
      providers: [
        {
          provide: TauriBridgeService,
          useValue: {
            isDesktop: true,
            invoke: async (command: string) => {
              commands.push(command);
              return command === 'recognize_crop' ? { text: 'balloon text', elapsedMs: 8 } : [];
            },
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(ReadingSourcesPage);
    fixture.detectChanges();
    const bytes = new Uint8Array(24);
    bytes.set([137, 80, 78, 71, 13, 10, 26, 10]);
    new DataView(bytes.buffer).setUint32(16, 100, false);
    new DataView(bytes.buffer).setUint32(20, 100, false);
    const file = new File([bytes], 'page.png', { type: 'image/png' });
    const input = fixture.nativeElement.querySelector('#source-image') as HTMLInputElement;
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    input.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.image-stage')).not.toBeNull();
    });

    const stage = fixture.nativeElement.querySelector('.image-stage') as HTMLDivElement;
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 100,
      bottom: 100,
      width: 100,
      height: 100,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    Object.defineProperty(stage, 'setPointerCapture', { value: vi.fn() });
    const pointer = (type: string, x: number, y: number): Event => {
      const event = new Event(type, { bubbles: true });
      Object.assign(event, { button: 0, pointerId: 1, clientX: x, clientY: y });
      return event;
    };
    stage.dispatchEvent(pointer('pointerdown', 10, 20));
    stage.dispatchEvent(pointer('pointermove', 80, 90));
    stage.dispatchEvent(pointer('pointerup', 80, 90));
    fixture.detectChanges();
    const selection = fixture.nativeElement.querySelector('.region-selection') as HTMLElement;
    expect(selection.style.left).toBe('10%');
    expect(selection.style.top).toBe('20%');

    const buttons = fixture.nativeElement.querySelectorAll(
      'button',
    ) as NodeListOf<HTMLButtonElement>;
    const recognize = Array.from(buttons).find((button) =>
      button.textContent?.includes('Reconhecer região selecionada'),
    );
    expect(recognize).toBeDefined();
    if (!recognize) throw new Error('Region OCR action was not rendered.');
    recognize.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(crop).toHaveBeenCalledTimes(1);
    const cropCall = crop.mock.calls[0];
    expect(cropCall?.[0]).toBeInstanceOf(Uint8Array);
    expect(cropCall?.[1].left).toBeCloseTo(0.1);
    expect(cropCall?.[1].top).toBeCloseTo(0.2);
    expect(cropCall?.[1].width).toBeCloseTo(0.7);
    expect(cropCall?.[1].height).toBeCloseTo(0.7);
    expect(commands.filter((command) => command === 'recognize_crop')).toHaveLength(2);
    expect((fixture.nativeElement.querySelector('#source-text') as HTMLTextAreaElement).value).toBe(
      'balloon text',
    );
    crop.mockRestore();
    fixture.destroy();
  });

  it('allows manual reading order and sends each region to OCR in that order', async () => {
    const crop = vi
      .spyOn(ReadingSourceService.prototype, 'cropPng')
      .mockImplementation(
        async (_bytes, selection) => new Uint8Array([Math.round(selection.left * 100)]),
      );
    const recognizedCrops: number[] = [];
    await TestBed.configureTestingModule({
      imports: [ReadingSourcesPage],
      providers: [
        {
          provide: TauriBridgeService,
          useValue: {
            isDesktop: true,
            invoke: async (command: string, payload?: unknown) => {
              if (command !== 'recognize_crop') return [];
              if (payload instanceof Uint8Array && payload.length === 1) {
                recognizedCrops.push(payload[0] ?? -1);
                return {
                  text: payload[0] === 60 ? 'second region' : 'first region',
                  elapsedMs: 3,
                };
              }
              return { text: 'page text', elapsedMs: 2 };
            },
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(ReadingSourcesPage);
    fixture.detectChanges();
    const bytes = new Uint8Array(24);
    bytes.set([137, 80, 78, 71, 13, 10, 26, 10]);
    new DataView(bytes.buffer).setUint32(16, 100, false);
    new DataView(bytes.buffer).setUint32(20, 100, false);
    const input = fixture.nativeElement.querySelector('#source-image') as HTMLInputElement;
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [new File([bytes], 'page.png', { type: 'image/png' })],
    });
    input.dispatchEvent(new Event('change'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.image-stage')).not.toBeNull();
    });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('#source-text')?.value).toBe('page text');
    });

    const stage = fixture.nativeElement.querySelector('.image-stage') as HTMLDivElement;
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 100,
      bottom: 100,
      width: 100,
      height: 100,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    Object.defineProperty(stage, 'setPointerCapture', { value: vi.fn() });
    const pointer = (type: string, x: number, y: number): Event => {
      const event = new Event(type, { bubbles: true });
      Object.assign(event, { button: 0, pointerId: 1, clientX: x, clientY: y });
      return event;
    };
    for (const [start, end] of [
      [
        [10, 10],
        [30, 30],
      ],
      [
        [60, 60],
        [80, 80],
      ],
    ]) {
      stage.dispatchEvent(pointer('pointerdown', start[0] ?? 0, start[1] ?? 0));
      stage.dispatchEvent(pointer('pointermove', end[0] ?? 0, end[1] ?? 0));
      stage.dispatchEvent(pointer('pointerup', end[0] ?? 0, end[1] ?? 0));
      fixture.detectChanges();
    }

    const moveSecondUp = fixture.nativeElement.querySelector(
      '[aria-label="Mover região 2 para cima"]',
    ) as HTMLButtonElement;
    moveSecondUp.click();
    fixture.detectChanges();
    const recognizeAll = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((button) => button.textContent?.includes('Reconhecer todas na ordem'));
    if (!recognizeAll) throw new Error('The ordered multi-region OCR action was not rendered.');
    recognizeAll.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(
        (fixture.nativeElement.querySelector('#source-text') as HTMLTextAreaElement).value,
      ).toBe('second region\nfirst region');
    });

    expect(crop.mock.calls.map((call) => Math.round(call[1].left * 100))).toEqual([60, 10]);
    expect(recognizedCrops).toEqual([60, 10]);
    crop.mockRestore();
    fixture.destroy();
  });
});
