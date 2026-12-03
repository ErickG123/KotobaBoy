import { describe, expect, it } from 'vitest';
import {
  parseCompanionWindowLayout,
  restoreCompanionWindowLayout,
} from './companion-window-layout.util';

describe('companion window layout', () => {
  it('rejects corrupt and out-of-range saved geometry', () => {
    expect(parseCompanionWindowLayout('{')).toBeNull();
    expect(
      parseCompanionWindowLayout(JSON.stringify({ x: 0, y: 0, width: 80, height: 400 })),
    ).toBeNull();
  });

  it('keeps saved geometry visible when the monitor bounds change', () => {
    expect(
      restoreCompanionWindowLayout({ x: 1880, y: 900, width: 700, height: 800 }, [
        { x: 0, y: 0, width: 1920, height: 1080 },
      ]),
    ).toEqual({ x: 1860, y: 900, width: 700, height: 800 });
  });

  it('centers on a connected monitor when the saved monitor is disconnected', () => {
    expect(
      restoreCompanionWindowLayout({ x: -2200, y: 200, width: 500, height: 600 }, [
        { x: 0, y: 0, width: 1600, height: 900 },
      ]),
    ).toEqual({ x: 550, y: 150, width: 500, height: 600 });
  });
});
