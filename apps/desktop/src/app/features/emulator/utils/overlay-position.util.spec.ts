import { clampOverlayPosition } from './overlay-position.util';

describe('clampOverlayPosition', () => {
  it('keeps the full overlay inside the stage margins', () => {
    expect(clampOverlayPosition({ xPercent: 0, yPercent: 100 }, 1_000, 600, 400, 120)).toEqual({
      xPercent: 21,
      yPercent: 89,
    });
  });

  it('centers an overlay that is larger than the stage', () => {
    expect(clampOverlayPosition({ xPercent: 90, yPercent: 10 }, 100, 100, 200, 120)).toEqual({
      xPercent: 50,
      yPercent: 50,
    });
  });

  it('returns a stable center when geometry is invalid', () => {
    expect(
      clampOverlayPosition(
        { xPercent: Number.NaN, yPercent: Number.POSITIVE_INFINITY },
        0,
        600,
        1,
        1,
      ),
    ).toEqual({ xPercent: 50, yPercent: 50 });
  });

  it('centers non-finite position values inside valid geometry', () => {
    expect(
      clampOverlayPosition(
        { xPercent: Number.NaN, yPercent: Number.POSITIVE_INFINITY },
        1_000,
        600,
        400,
        120,
      ),
    ).toEqual({ xPercent: 50, yPercent: 50 });
  });
});
