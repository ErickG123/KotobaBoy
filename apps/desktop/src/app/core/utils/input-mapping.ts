import type { GamepadAxisCalibrations } from '../../shared/models/gamepad-axis-calibration.model';

export type GameKeyAction =
  'right' | 'left' | 'up' | 'down' | 'a' | 'b' | 'start' | 'select' | 'l' | 'r';

export type GamepadAction = GameKeyAction;
export type GameKeyBindings = Record<GameKeyAction, string>;
export type GamepadButtonBindings = Record<GamepadAction, number>;
export type GamepadAxisDirection = -1 | 1;
export type GamepadAxisBinding = { axis: number; direction: GamepadAxisDirection };
export type GamepadAxisBindings = Pick<
  Record<GamepadAction, GamepadAxisBinding>,
  'right' | 'left' | 'up' | 'down'
>;

export const DEFAULT_GAMEPAD_AXIS_BINDINGS: GamepadAxisBindings = {
  right: { axis: 0, direction: 1 },
  left: { axis: 0, direction: -1 },
  up: { axis: 1, direction: -1 },
  down: { axis: 1, direction: 1 },
};

export const GAMEPAD_DIRECTION_ACTIONS = ['right', 'left', 'up', 'down'] as const;
export type GamepadDirectionAction = (typeof GAMEPAD_DIRECTION_ACTIONS)[number];

export const GAME_KEY_ACTIONS: GameKeyAction[] = [
  'up',
  'down',
  'left',
  'right',
  'a',
  'b',
  'start',
  'select',
  'l',
  'r',
];

export const DEFAULT_GAME_KEY_BINDINGS: GameKeyBindings = {
  right: 'ArrowRight',
  left: 'ArrowLeft',
  up: 'ArrowUp',
  down: 'ArrowDown',
  a: 'KeyZ',
  b: 'KeyX',
  start: 'Enter',
  select: 'Backspace',
  l: 'KeyA',
  r: 'KeyS',
};

export const DEFAULT_GAMEPAD_BUTTON_BINDINGS: GamepadButtonBindings = {
  a: 0,
  b: 1,
  select: 8,
  start: 9,
  right: 15,
  left: 14,
  up: 12,
  down: 13,
  l: 4,
  r: 5,
};

export const GAME_KEY_BITS: Record<GameKeyAction, number> = {
  a: 1 << 0,
  b: 1 << 1,
  start: 1 << 2,
  select: 1 << 3,
  right: 1 << 4,
  left: 1 << 5,
  up: 1 << 6,
  down: 1 << 7,
  l: 1 << 8,
  r: 1 << 9,
};

export function mapGamepadToKeys(
  gamepad: Pick<Gamepad, 'buttons' | 'axes'>,
  platform: string,
  bindings: GamepadButtonBindings = DEFAULT_GAMEPAD_BUTTON_BINDINGS,
  deadzone = 0.5,
  axisBindings: GamepadAxisBindings = DEFAULT_GAMEPAD_AXIS_BINDINGS,
  axisCalibrations: GamepadAxisCalibrations = {},
): number {
  let keys = 0;
  const axisThreshold = Number.isFinite(deadzone) ? Math.max(0.1, Math.min(0.9, deadzone)) : 0.5;
  const actions: GameKeyAction[] = ['a', 'b', 'start', 'select', 'right', 'left', 'up', 'down'];
  if (platform.toLowerCase() === 'gba') actions.push('l', 'r');
  for (const action of actions) {
    if (gamepad.buttons[bindings[action]]?.pressed) keys |= GAME_KEY_BITS[action];
  }
  for (const action of GAMEPAD_DIRECTION_ACTIONS) {
    const binding = axisBindings[action];
    const rawValue = gamepad.axes[binding.axis] ?? 0;
    const calibratedValue = normalizeGamepadAxis(
      rawValue,
      binding.direction,
      axisCalibrations[binding.axis],
    );
    if (calibratedValue > axisThreshold) {
      keys |= GAME_KEY_BITS[action];
    }
  }
  return keys;
}

export function calibrateGamepadAxes(
  neutralSamples: readonly (readonly number[])[],
  minimumValues: readonly number[],
  maximumValues: readonly number[],
): GamepadAxisCalibrations {
  const calibrations: GamepadAxisCalibrations = {};
  const axisCount = Math.min(16, minimumValues.length, maximumValues.length);
  for (let axis = 0; axis < axisCount; axis += 1) {
    const samples = neutralSamples
      .map((sample) => sample[axis])
      .filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
      .sort((left, right) => left - right);
    const minimum = minimumValues[axis];
    const maximum = maximumValues[axis];
    if (samples.length === 0 || !Number.isFinite(minimum) || !Number.isFinite(maximum)) continue;
    const middle = Math.floor(samples.length / 2);
    const center =
      samples.length % 2 === 0 ? (samples[middle - 1] + samples[middle]) / 2 : samples[middle];
    if (
      minimum >= -1 &&
      maximum <= 1 &&
      center >= -1 &&
      center <= 1 &&
      minimum < center - 0.25 &&
      maximum > center + 0.25 &&
      center - minimum >= 0.25 &&
      maximum - center >= 0.25
    ) {
      calibrations[axis] = { minimum, center, maximum };
    }
  }
  return calibrations;
}

function normalizeGamepadAxis(
  value: number,
  direction: GamepadAxisDirection,
  calibration: GamepadAxisCalibrations[number] | undefined,
): number {
  if (!Number.isFinite(value)) return 0;
  if (!calibration) return value * direction;
  const range =
    direction > 0
      ? calibration.maximum - calibration.center
      : calibration.center - calibration.minimum;
  if (!Number.isFinite(range) || range <= 0) return 0;
  const offset = direction > 0 ? value - calibration.center : calibration.center - value;
  return Math.max(0, Math.min(1, offset / range));
}

export function rebindGamepadAxis(
  bindings: GamepadAxisBindings,
  action: GamepadDirectionAction,
  binding: GamepadAxisBinding,
): GamepadAxisBindings {
  const previousBinding = bindings[action];
  const displacedAction = GAMEPAD_DIRECTION_ACTIONS.find(
    (key) => bindings[key].axis === binding.axis && bindings[key].direction === binding.direction,
  );
  const updated = { ...bindings, [action]: binding };
  if (displacedAction && displacedAction !== action) updated[displacedAction] = previousBinding;
  return updated;
}

export function formatGamepadAxis(binding: GamepadAxisBinding): string {
  return `Eixo ${binding.axis + 1} ${binding.direction < 0 ? '−' : '+'}`;
}

export function combineInputMasks(
  keyboardKeys: number,
  gamepadKeys: number,
  windowFocused: boolean,
): number {
  return keyboardKeys | (windowFocused ? gamepadKeys : 0);
}

export function rebindGameKey(
  bindings: GameKeyBindings,
  action: GameKeyAction,
  code: string,
): GameKeyBindings {
  const previousCode = bindings[action];
  const displacedAction = (Object.keys(bindings) as GameKeyAction[]).find(
    (key) => bindings[key] === code,
  );
  const updated = { ...bindings, [action]: code };
  if (displacedAction && displacedAction !== action) updated[displacedAction] = previousCode;
  return updated;
}

export function rebindGamepadButton(
  bindings: GamepadButtonBindings,
  action: GamepadAction,
  button: number,
): GamepadButtonBindings {
  const previousButton = bindings[action];
  const displacedAction = (Object.keys(bindings) as GamepadAction[]).find(
    (key) => bindings[key] === button,
  );
  const updated = { ...bindings, [action]: button };
  if (displacedAction && displacedAction !== action) updated[displacedAction] = previousButton;
  return updated;
}

export function readGameKeyBindings(): GameKeyBindings {
  try {
    const stored = localStorage.getItem('kotobaboy.game-key-bindings.v1');
    if (!stored) return { ...DEFAULT_GAME_KEY_BINDINGS };
    const parsed = JSON.parse(stored) as Partial<GameKeyBindings>;
    const bindings = { ...DEFAULT_GAME_KEY_BINDINGS };
    for (const action of Object.keys(bindings) as GameKeyAction[]) {
      if (typeof parsed[action] === 'string' && parsed[action]) bindings[action] = parsed[action];
    }
    return bindings;
  } catch {
    return { ...DEFAULT_GAME_KEY_BINDINGS };
  }
}

export function readGamepadButtonBindings(): GamepadButtonBindings {
  try {
    const stored = localStorage.getItem('kotobaboy.gamepad-button-bindings.v1');
    if (!stored) return { ...DEFAULT_GAMEPAD_BUTTON_BINDINGS };
    const parsed = JSON.parse(stored) as Partial<GamepadButtonBindings>;
    const bindings = { ...DEFAULT_GAMEPAD_BUTTON_BINDINGS };
    for (const action of Object.keys(bindings) as GamepadAction[]) {
      if (Number.isInteger(parsed[action]) && parsed[action]! >= 0 && parsed[action]! < 32) {
        bindings[action] = parsed[action]!;
      }
    }
    return bindings;
  } catch {
    return { ...DEFAULT_GAMEPAD_BUTTON_BINDINGS };
  }
}

export function formatKeyCode(code: string): string {
  return code.replace(/^Key/, '').replace(/^Arrow/, '');
}

export function gameKeyActionLabel(action: GameKeyAction): string {
  return {
    right: 'Direita',
    left: 'Esquerda',
    up: 'Cima',
    down: 'Baixo',
    a: 'A',
    b: 'B',
    start: 'Start',
    select: 'Select',
    l: 'L',
    r: 'R',
  }[action];
}
