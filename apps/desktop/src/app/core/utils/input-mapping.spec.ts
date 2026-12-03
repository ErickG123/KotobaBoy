import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GAMEPAD_AXIS_BINDINGS,
  DEFAULT_GAMEPAD_BUTTON_BINDINGS,
  GAME_KEY_BITS,
  calibrateGamepadAxes,
  mapGamepadToKeys,
  rebindGamepadAxis,
} from './input-mapping';

describe('mapGamepadToKeys', () => {
  it('applies a configurable analog deadzone', () => {
    const gamepad = { buttons: [], axes: [0.4, 0] };

    expect(mapGamepadToKeys(gamepad, 'gb', undefined, 0.5)).toBe(0);
    expect(mapGamepadToKeys(gamepad, 'gb', undefined, 0.3)).toBe(GAME_KEY_BITS.right);
  });

  it('clamps invalid deadzone values to the safe default', () => {
    const gamepad = { buttons: [], axes: [0.4, 0] };

    expect(mapGamepadToKeys(gamepad, 'gb', undefined, Number.NaN)).toBe(0);
    expect(mapGamepadToKeys(gamepad, 'gb', undefined, 0.01)).toBe(GAME_KEY_BITS.right);
  });

  it('maps calibrated axes and swaps conflicting axis directions', () => {
    const movedRight = mapGamepadToKeys(
      { buttons: [], axes: [0.8, 0] },
      'gb',
      DEFAULT_GAMEPAD_BUTTON_BINDINGS,
      0.5,
      DEFAULT_GAMEPAD_AXIS_BINDINGS,
    );
    expect(movedRight & GAME_KEY_BITS.right).toBe(GAME_KEY_BITS.right);

    const bindings = rebindGamepadAxis(DEFAULT_GAMEPAD_AXIS_BINDINGS, 'right', {
      axis: 2,
      direction: -1,
    });
    expect(bindings.right).toEqual({ axis: 2, direction: -1 });
    expect(bindings.left).toEqual({ axis: 0, direction: -1 });
    expect(
      mapGamepadToKeys({ buttons: [], axes: [0, 0, -0.9] }, 'gb', undefined, 0.5, bindings) &
        GAME_KEY_BITS.right,
    ).toBe(GAME_KEY_BITS.right);
  });

  it('uses the neutral median and stores axes only after both extremes are reached', () => {
    expect(
      calibrateGamepadAxes(
        [
          [0.1, 0],
          [0.2, 0.05],
          [0.3, -0.05],
        ],
        [-0.8, -0.2],
        [0.9, 0.2],
      ),
    ).toEqual({ 0: { minimum: -0.8, center: 0.2, maximum: 0.9 } });
  });

  it('applies asymmetric calibration before the deadzone threshold', () => {
    const keys = mapGamepadToKeys(
      { buttons: [], axes: [0.55, 0] },
      'gb',
      undefined,
      0.4,
      DEFAULT_GAMEPAD_AXIS_BINDINGS,
      { 0: { minimum: -0.5, center: 0.5, maximum: 0.7 } },
    );

    expect(keys & GAME_KEY_BITS.right).toBe(0);
  });
});
