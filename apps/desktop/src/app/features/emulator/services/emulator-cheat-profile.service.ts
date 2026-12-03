import { Injectable } from '@angular/core';
import type { EmulatorCheatEntry, EmulatorCheatFormat } from '../models/cheat-entry.model';

const STORAGE_PREFIX = 'kotobaboy.emulator.cheats.v1';
const CHEAT_FORMATS: readonly EmulatorCheatFormat[] = [
  'game_boy_auto',
  'game_boy_game_shark',
  'game_boy_game_genie',
  'game_boy_vba',
  'game_advance_auto',
  'game_advance_code_breaker',
  'game_advance_game_shark',
  'game_advance_action_replay',
  'game_advance_vba',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCheatFormat(value: unknown): value is EmulatorCheatFormat {
  return typeof value === 'string' && CHEAT_FORMATS.some((format) => format === value);
}

function isCheatEntry(value: unknown): value is EmulatorCheatEntry {
  return (
    isRecord(value) &&
    typeof value['id'] === 'string' &&
    value['id'].length > 0 &&
    value['id'].length <= 64 &&
    typeof value['name'] === 'string' &&
    value['name'].trim().length > 0 &&
    value['name'].length <= 64 &&
    typeof value['code'] === 'string' &&
    value['code'].trim().length > 0 &&
    value['code'].length <= 128 &&
    isCheatFormat(value['format']) &&
    (value['origin'] === 'manual' || value['origin'] === 'imported_file') &&
    typeof value['enabled'] === 'boolean'
  );
}

function storageKey(romSha256: string): string {
  return `${STORAGE_PREFIX}.${romSha256.toLowerCase()}`;
}

@Injectable({ providedIn: 'root' })
export class EmulatorCheatProfileService {
  load(romSha256: string): EmulatorCheatEntry[] {
    if (!/^[a-f\d]{64}$/i.test(romSha256)) return [];
    try {
      const serialized = localStorage.getItem(storageKey(romSha256));
      if (!serialized) return [];
      const parsed: unknown = JSON.parse(serialized);
      if (!Array.isArray(parsed) || parsed.length > 128 || !parsed.every(isCheatEntry)) return [];
      return parsed;
    } catch {
      return [];
    }
  }

  save(romSha256: string, cheats: EmulatorCheatEntry[]): boolean {
    if (
      !/^[a-f\d]{64}$/i.test(romSha256) ||
      cheats.length > 128 ||
      !cheats.every(isCheatEntry) ||
      new Set(cheats.map((cheat) => cheat.id)).size !== cheats.length
    ) {
      return false;
    }
    try {
      localStorage.setItem(storageKey(romSha256), JSON.stringify(cheats));
      return true;
    } catch {
      return false;
    }
  }
}
