import { afterEach, describe, expect, it, vi } from 'vitest';
import { compositeCanvasWithOverlay } from './overlay-screenshot.adapter';

describe('compositeCanvasWithOverlay', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('composites the visible localized overlay over the raw game canvas without the drag control', async () => {
    const stage = document.createElement('div');
    const overlay = document.createElement('div');
    const handle = document.createElement('button');
    handle.className = 'overlay-drag-handle';
    handle.textContent = 'Mover';
    const source = document.createElement('span');
    source.className = 'overlay-source';
    source.textContent = '猫';
    const translation = document.createElement('span');
    translation.textContent = 'Gato';
    overlay.append(handle, source, translation);
    document.body.append(stage, overlay);
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 20, 480, 320));
    vi.spyOn(overlay, 'getBoundingClientRect').mockReturnValue(new DOMRect(130, 220, 240, 70));

    const canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = 160;
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 20, 480, 320));
    const drawImage = vi.fn();
    const context = {
      drawImage,
      globalCompositeOperation: 'source-over',
    } as unknown as CanvasRenderingContext2D;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
    const close = vi.fn();
    let serialized = '';
    vi.stubGlobal('createImageBitmap', async (blob: Blob): Promise<ImageBitmap> => {
      serialized = await blob.text();
      return { width: 240, height: 160, close };
    });

    const composite = await compositeCanvasWithOverlay(canvas, stage, overlay);

    expect(composite.width).toBe(240);
    expect(composite.height).toBe(160);
    expect(serialized).toContain('猫');
    expect(serialized).toContain('Gato');
    expect(serialized).not.toContain('Mover');
    expect(serialized).toContain('x="120"');
    expect(serialized).toContain('y="200"');
    expect(drawImage).toHaveBeenCalledTimes(2);
    expect(context.globalCompositeOperation).toBe('source-over');
    expect(close).toHaveBeenCalledOnce();
  });

  it('maps the overlay through the contained image area when the stage has a different ratio', async () => {
    const stage = document.createElement('div');
    const overlay = document.createElement('div');
    document.body.append(stage, overlay);
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 320));
    vi.spyOn(overlay, 'getBoundingClientRect').mockReturnValue(new DOMRect(80, 180, 240, 50));
    const canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = 160;
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 320));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
      globalCompositeOperation: 'source-over',
    } as unknown as CanvasRenderingContext2D);
    vi.stubGlobal('createImageBitmap', async (blob: Blob): Promise<ImageBitmap> => {
      const serialized = await blob.text();
      const viewBox = serialized.match(/viewBox="([^"]+)"/)?.[1];
      expect(viewBox).toBeDefined();
      const [, top, width, height] = (viewBox ?? '').split(' ').map(Number);
      expect(top).toBeGreaterThan(0);
      expect(width / height).toBeCloseTo(1.5);
      return { width: 240, height: 160, close: vi.fn() };
    });

    await compositeCanvasWithOverlay(canvas, stage, overlay);
  });

  it('rejects a zero-sized stage instead of returning a misleading image', async () => {
    const stage = document.createElement('div');
    const overlay = document.createElement('div');
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 0, 0));
    vi.spyOn(overlay, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1, 1));

    await expect(
      compositeCanvasWithOverlay(document.createElement('canvas'), stage, overlay),
    ).rejects.toThrow('medir a legenda');
  });
});
