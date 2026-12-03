import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { TauriBridgeService } from '../../core/services/tauri-bridge.service';
import { ReadingSourcesPage } from './reading-sources.page';

describe('ReadingSourcesPage', () => {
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
});
