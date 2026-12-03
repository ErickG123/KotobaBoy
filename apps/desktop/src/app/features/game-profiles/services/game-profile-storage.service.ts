import { Injectable } from '@angular/core';
import type {
  GameProfile,
  GameProfilePackage,
  GameProfileRegion,
} from '../models/game-profile.model';
import type { OcrPreprocessing } from '../../../shared/models/ocr-image.model';

const STORAGE_PREFIX = 'kotobaboy.game-profiles.v1';
const MAX_PROFILES_PER_GAME = 32;
const MAX_PACKAGE_BYTES = 64 * 1024;
const PREPROCESSING_MODES: readonly OcrPreprocessing[] = [
  'original',
  'nearest-2x',
  'nearest-4x',
  'nearest-6x',
  'gray-contrast-4x',
  'threshold-4x',
];

@Injectable({ providedIn: 'root' })
export class GameProfileStorageService {
  list(gameSha256: string): GameProfile[] {
    if (!isHash(gameSha256)) return [];
    try {
      const serialized = localStorage.getItem(storageKey(gameSha256));
      if (!serialized || serialized.length > MAX_PACKAGE_BYTES * MAX_PROFILES_PER_GAME) return [];
      const parsed: unknown = JSON.parse(serialized);
      if (!Array.isArray(parsed) || parsed.length > MAX_PROFILES_PER_GAME) return [];
      return parsed.filter(
        (profile): profile is GameProfile =>
          isGameProfile(profile) && profile.gameSha256 === gameSha256.toLowerCase(),
      );
    } catch {
      return [];
    }
  }

  save(profile: GameProfile): boolean {
    if (!isGameProfile(profile)) return false;
    const existing = this.list(profile.gameSha256).filter((entry) => entry.id !== profile.id);
    if (existing.length >= MAX_PROFILES_PER_GAME) return false;
    try {
      localStorage.setItem(storageKey(profile.gameSha256), JSON.stringify([...existing, profile]));
      return true;
    } catch {
      return false;
    }
  }

  remove(gameSha256: string, profileId: string): boolean {
    if (!isHash(gameSha256) || !profileId) return false;
    try {
      const next = this.list(gameSha256).filter((entry) => entry.id !== profileId);
      localStorage.setItem(storageKey(gameSha256), JSON.stringify(next));
      return true;
    } catch {
      return false;
    }
  }

  parsePackage(serialized: string, expectedHash: string): GameProfilePackage | null {
    if (
      !isHash(expectedHash) ||
      serialized.length > MAX_PACKAGE_BYTES ||
      new TextEncoder().encode(serialized).length > MAX_PACKAGE_BYTES
    ) {
      return null;
    }
    try {
      const parsed: unknown = JSON.parse(serialized);
      if (!isRecord(parsed)) return null;
      const profile = parsed['profile'];
      if (
        parsed['schemaVersion'] !== 1 ||
        (parsed['source'] !== 'manual' && parsed['source'] !== 'imported_file') ||
        !isGameProfile(profile) ||
        profile.gameSha256 !== expectedHash.toLowerCase()
      ) {
        return null;
      }
      return {
        schemaVersion: 1,
        source: 'imported_file',
        profile: { ...profile, id: crypto.randomUUID() },
      };
    } catch {
      return null;
    }
  }

  serialize(profile: GameProfile): string | null {
    if (!isGameProfile(profile)) return null;
    const serialized = JSON.stringify({ schemaVersion: 1, source: 'manual', profile }, null, 2);
    return new TextEncoder().encode(serialized).length <= MAX_PACKAGE_BYTES ? serialized : null;
  }
}

function storageKey(gameSha256: string): string {
  return `${STORAGE_PREFIX}.${gameSha256.toLowerCase()}`;
}

function isHash(value: string): boolean {
  return /^[a-f\d]{64}$/i.test(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isGameProfile(value: unknown): value is GameProfile {
  if (!isRecord(value)) return false;
  const platform = value['platform'];
  const regions = value['regions'];
  return (
    value['schemaVersion'] === 1 &&
    typeof value['id'] === 'string' &&
    value['id'].length > 0 &&
    value['id'].length <= 64 &&
    typeof value['name'] === 'string' &&
    value['name'].trim().length > 0 &&
    value['name'].length <= 64 &&
    typeof value['gameSha256'] === 'string' &&
    isHash(value['gameSha256']) &&
    (platform === 'gb' || platform === 'gbc' || platform === 'gba') &&
    (value['gameRevision'] === null || typeof value['gameRevision'] === 'string') &&
    value['strategy'] === 'ocr' &&
    Array.isArray(regions) &&
    regions.length <= 32 &&
    regions.every((region) => isRegion(region, platform))
  );
}

function isRegion(value: unknown, platform: GameProfile['platform']): value is GameProfileRegion {
  if (!isRecord(value)) return false;
  const width = platform === 'gba' ? 240 : 160;
  const height = platform === 'gba' ? 160 : 144;
  const x = value['x'];
  const y = value['y'];
  const regionWidth = value['width'];
  const regionHeight = value['height'];
  const order = value['order'];
  const preprocessing = value['preprocessing'];
  return (
    typeof value['id'] === 'string' &&
    value['id'].length > 0 &&
    value['id'].length <= 64 &&
    typeof value['name'] === 'string' &&
    value['name'].trim().length > 0 &&
    value['name'].length <= 64 &&
    typeof order === 'number' &&
    Number.isInteger(order) &&
    order >= 1 &&
    order <= 32 &&
    typeof x === 'number' &&
    Number.isInteger(x) &&
    typeof y === 'number' &&
    Number.isInteger(y) &&
    typeof regionWidth === 'number' &&
    Number.isInteger(regionWidth) &&
    typeof regionHeight === 'number' &&
    Number.isInteger(regionHeight) &&
    x >= 0 &&
    y >= 0 &&
    regionWidth > 0 &&
    regionHeight > 0 &&
    x + regionWidth <= width &&
    y + regionHeight <= height &&
    isPreprocessing(preprocessing)
  );
}

function isPreprocessing(value: unknown): value is OcrPreprocessing {
  return typeof value === 'string' && PREPROCESSING_MODES.some((mode) => mode === value);
}
