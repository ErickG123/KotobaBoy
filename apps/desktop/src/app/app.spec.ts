import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { combineInputMasks, DEFAULT_GAMEPAD_BUTTON_BINDINGS, DEFAULT_GAME_KEY_BINDINGS, mapGamepadToKeys, parsePcmPacket, rebindGameKey, rebindGamepadButton } from './pages';
import { ocrImageOptions, preprocessOcrPixels, type OcrPreprocessing } from './ocr-image';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('creates the desktop shell', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('labels browser rendering as a preview instead of claiming desktop services', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Prévia web');
    expect(fixture.nativeElement.textContent).toContain('não está conectada ao runtime desktop');
  });
});

describe('gamepad mapping', () => {
  const gamepad = (pressed: number[], axes = [0, 0]) => ({
    buttons: Array.from({ length: 16 }, (_, index) => ({ pressed: pressed.includes(index) }) as GamepadButton),
    axes,
  });

  it('maps standard face, menu, and directional buttons to GB controls', () => {
    expect(mapGamepadToKeys(gamepad([0, 1, 8, 9, 12, 13, 14, 15]), 'gb')).toBe(0xff);
  });

  it('maps GBA shoulder buttons and ignores them on GB', () => {
    const pad = gamepad([4, 5]);
    expect(mapGamepadToKeys(pad, 'gb')).toBe(0);
    expect(mapGamepadToKeys(pad, 'gba')).toBe((1 << 8) | (1 << 9));
  });

  it('maps analog axes with a half-range dead zone', () => {
    expect(mapGamepadToKeys(gamepad([], [-0.6, 0.7]), 'gbc')).toBe((1 << 5) | (1 << 7));
    expect(mapGamepadToKeys(gamepad([], [0.4, -0.4]), 'gbc')).toBe(0);
  });

  it('releases gamepad state after the app loses focus', () => {
    expect(combineInputMasks(1 << 0, (1 << 7) | (1 << 8), false)).toBe(1 << 0);
    expect(combineInputMasks(1 << 0, 1 << 8, true)).toBe((1 << 0) | (1 << 8));
  });
});

describe('keyboard remapping', () => {
  it('swaps a key already assigned to another action', () => {
    const bindings = rebindGameKey(DEFAULT_GAME_KEY_BINDINGS, 'a', 'ArrowUp');
    expect(bindings.a).toBe('ArrowUp');
    expect(bindings.up).toBe('KeyZ');
    expect(bindings.b).toBe('KeyX');
  });

  it('keeps default bindings unique', () => {
    expect(new Set(Object.values(DEFAULT_GAME_KEY_BINDINGS)).size).toBe(10);
  });
});

describe('gamepad remapping', () => {
  it('maps a custom button and swaps conflicting button assignments', () => {
    const custom = rebindGamepadButton(DEFAULT_GAMEPAD_BUTTON_BINDINGS, 'a', 1);
    expect(custom.a).toBe(1);
    expect(custom.b).toBe(0);
    const pad = { buttons: Array.from({ length: 16 }, (_, index) => ({ pressed: index === 0 }) as GamepadButton), axes: [0, 0] };
    expect(mapGamepadToKeys(pad, 'gb', custom)).toBe(1 << 1);
  });
});

describe('PCM packet parsing', () => {
  it('reads the source rate and interleaved stereo frames', () => {
    const bytes = new ArrayBuffer(12);
    const view = new DataView(bytes);
    view.setUint32(0, 96_000, true);
    view.setInt16(4, 123, true);
    view.setInt16(6, -456, true);
    view.setInt16(8, 789, true);
    view.setInt16(10, -12, true);
    const packet = parsePcmPacket(bytes);
    expect(packet?.sampleRate).toBe(96_000);
    expect(packet?.frameCount).toBe(2);
    expect(packet?.view.getInt16(packet.dataOffset, true)).toBe(123);
    expect(packet?.view.getInt16(packet.dataOffset + 2, true)).toBe(-456);
  });

  it('rejects truncated headers, unsupported rates, and incomplete stereo frames', () => {
    expect(parsePcmPacket(new ArrayBuffer(3))).toBeNull();
    const badRate = new ArrayBuffer(8);
    new DataView(badRate).setUint32(0, 4_410, true);
    expect(parsePcmPacket(badRate)).toBeNull();
    const partial = new ArrayBuffer(6);
    new DataView(partial).setUint32(0, 96_000, true);
    expect(parsePcmPacket(partial)).toBeNull();
  });
});

describe('OCR image preprocessing', () => {
  it('keeps original as the default and maps nearest-neighbor scale options', () => {
    expect(ocrImageOptions('original')).toEqual({ scale: 1, filter: 'none' });
    expect((['nearest-2x', 'nearest-4x', 'nearest-6x'] as OcrPreprocessing[]).map(ocrImageOptions)).toEqual([
      { scale: 2, filter: 'none' }, { scale: 4, filter: 'none' }, { scale: 6, filter: 'none' },
    ]);
    expect(ocrImageOptions('gray-contrast-4x')).toEqual({ scale: 4, filter: 'gray-contrast' });
    expect(ocrImageOptions('threshold-4x')).toEqual({ scale: 4, filter: 'threshold' });
  });

  it('applies grayscale contrast and threshold while preserving alpha', () => {
    const pixels = new Uint8ClampedArray([255, 0, 0, 77, 20, 20, 20, 123]);
    preprocessOcrPixels(pixels, 'gray-contrast');
    expect(pixels[0]).toBe(pixels[1]);
    expect(pixels[1]).toBe(pixels[2]);
    expect(pixels[3]).toBe(77);
    const thresholded = new Uint8ClampedArray([220, 220, 220, 255, 30, 30, 30, 255]);
    preprocessOcrPixels(thresholded, 'threshold');
    expect([...thresholded]).toEqual([255, 255, 255, 255, 0, 0, 0, 255]);
  });
});
