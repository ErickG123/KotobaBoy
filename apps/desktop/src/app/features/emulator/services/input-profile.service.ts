import { Injectable } from '@angular/core';
import {
  DEFAULT_GAMEPAD_BUTTON_BINDINGS,
  DEFAULT_GAMEPAD_AXIS_BINDINGS,
  GAMEPAD_DIRECTION_ACTIONS,
  GAME_KEY_ACTIONS,
  readGamepadButtonBindings,
} from '../../../core/utils/input-mapping';
import type { EmulatorInputProfile } from '../models/input-profile.model';
import type { GamepadAxisCalibration } from '../../../shared/models/gamepad-axis-calibration.model';

const PROFILE_PREFIX = 'kotobaboy.emulator.input-profile.v1';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function profileStorageKey(gameSha256: string, deviceId: string): string {
  const safeDeviceId = encodeURIComponent(deviceId).slice(0, 120);
  return `${PROFILE_PREFIX}.${gameSha256}.${safeDeviceId}`;
}

@Injectable({ providedIn: 'root' })
export class EmulatorInputProfileService {
  load(gameSha256: string, deviceId: string): EmulatorInputProfile {
    const profile: EmulatorInputProfile = {
      gameSha256,
      deviceId,
      buttonBindings: readGamepadButtonBindings(),
      axisBindings: { ...DEFAULT_GAMEPAD_AXIS_BINDINGS },
      axisCalibrations: {},
      deadzone: 0.5,
    };
    try {
      const serialized = localStorage.getItem(profileStorageKey(gameSha256, deviceId));
      if (!serialized) return profile;
      const parsed: unknown = JSON.parse(serialized);
      if (!isRecord(parsed)) return profile;
      if (isRecord(parsed['buttonBindings'])) {
        const bindings = { ...DEFAULT_GAMEPAD_BUTTON_BINDINGS };
        for (const action of GAME_KEY_ACTIONS) {
          const value = parsed['buttonBindings'][action];
          if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < 32) {
            bindings[action] = value;
          }
        }
        profile.buttonBindings = bindings;
      }
      if (isRecord(parsed['axisBindings'])) {
        const bindings = { ...DEFAULT_GAMEPAD_AXIS_BINDINGS };
        for (const action of GAMEPAD_DIRECTION_ACTIONS) {
          const value = parsed['axisBindings'][action];
          if (!isRecord(value)) continue;
          const axis = value['axis'];
          const direction = value['direction'];
          if (
            typeof axis === 'number' &&
            Number.isInteger(axis) &&
            axis >= 0 &&
            axis < 16 &&
            (direction === -1 || direction === 1)
          ) {
            bindings[action] = { axis, direction };
          }
        }
        profile.axisBindings = bindings;
      }
      if (isRecord(parsed['axisCalibrations'])) {
        const calibrations: EmulatorInputProfile['axisCalibrations'] = {};
        for (const [key, value] of Object.entries(parsed['axisCalibrations'])) {
          const axis = Number(key);
          if (!Number.isInteger(axis) || axis < 0 || axis >= 16 || !isRecord(value)) continue;
          const minimum = value['minimum'];
          const center = value['center'];
          const maximum = value['maximum'];
          if (
            typeof minimum === 'number' &&
            Number.isFinite(minimum) &&
            minimum >= -1 &&
            minimum <= 1 &&
            typeof center === 'number' &&
            Number.isFinite(center) &&
            center >= -1 &&
            center <= 1 &&
            typeof maximum === 'number' &&
            Number.isFinite(maximum) &&
            maximum >= -1 &&
            maximum <= 1 &&
            minimum < center &&
            center < maximum
          ) {
            calibrations[axis] = { minimum, center, maximum } satisfies GamepadAxisCalibration;
          }
        }
        profile.axisCalibrations = calibrations;
      }
      const deadzone = parsed['deadzone'];
      if (typeof deadzone === 'number' && Number.isFinite(deadzone)) {
        profile.deadzone = Math.max(0.1, Math.min(0.9, deadzone));
      }
    } catch {
      return profile;
    }
    return profile;
  }

  save(profile: EmulatorInputProfile): void {
    try {
      localStorage.setItem(
        profileStorageKey(profile.gameSha256, profile.deviceId),
        JSON.stringify(profile),
      );
    } catch {
      /* Local profile storage can be unavailable in restricted WebView contexts. */
    }
  }

  reset(gameSha256: string, deviceId: string): EmulatorInputProfile {
    try {
      localStorage.removeItem(profileStorageKey(gameSha256, deviceId));
    } catch {
      /* Keep in-memory defaults when local storage is unavailable. */
    }
    return {
      gameSha256,
      deviceId,
      buttonBindings: { ...DEFAULT_GAMEPAD_BUTTON_BINDINGS },
      axisBindings: { ...DEFAULT_GAMEPAD_AXIS_BINDINGS },
      axisCalibrations: {},
      deadzone: 0.5,
    };
  }
}
