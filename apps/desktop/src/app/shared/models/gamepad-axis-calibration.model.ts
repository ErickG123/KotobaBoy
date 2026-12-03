export interface GamepadAxisCalibration {
  minimum: number;
  center: number;
  maximum: number;
}

export type GamepadAxisCalibrations = Record<number, GamepadAxisCalibration>;
