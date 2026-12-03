import type { GamepadAxisBindings, GamepadButtonBindings } from '../../../core/utils/input-mapping';
import type { GamepadAxisCalibrations } from '../../../shared/models/gamepad-axis-calibration.model';

export interface EmulatorInputProfile {
  gameSha256: string;
  deviceId: string;
  buttonBindings: GamepadButtonBindings;
  axisBindings: GamepadAxisBindings;
  axisCalibrations: GamepadAxisCalibrations;
  deadzone: number;
}
