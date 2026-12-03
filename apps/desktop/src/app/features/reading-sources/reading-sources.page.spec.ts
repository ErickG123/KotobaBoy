import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { TauriBridgeService } from '../../core/services/tauri-bridge.service';
import { ReadingSourcesPage } from './reading-sources.page';

describe('ReadingSourcesPage', () => {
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
