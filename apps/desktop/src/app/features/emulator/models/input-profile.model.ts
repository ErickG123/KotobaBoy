import type { GamepadAxisBindings, GamepadButtonBindings } from '../../../core/utils/input-mapping';

export interface EmulatorInputProfile {
  gameSha256: string;
  deviceId: string;
  buttonBindings: GamepadButtonBindings;
  axisBindings: GamepadAxisBindings;
  deadzone: number;
}
