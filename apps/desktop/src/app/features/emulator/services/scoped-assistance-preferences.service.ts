import { Injectable, signal } from '@angular/core';
import type { AssistanceLevel } from '../../../shared/models/preferences.model';
import type {
  AssistancePreferenceScope,
  ScopedAssistanceOverride,
  ScopedAssistancePreferences,
} from '../models/scoped-assistance.model';

const STORAGE_KEY = 'kotobaboy.study.scoped-assistance.v1';
const MAX_OVERRIDES = 256;

function isLevel(value: unknown): value is AssistanceLevel {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 4;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parsePreferences(value: unknown): ScopedAssistancePreferences {
  if (!isRecord(value)) return { scope: 'device', overrides: [] };
  const scope = value['scope'];
  const overrides = value['overrides'];
  const safeOverrides: ScopedAssistanceOverride[] = [];
  if (Array.isArray(overrides)) {
    for (const candidate of overrides.slice(-MAX_OVERRIDES)) {
      if (!isRecord(candidate)) continue;
      const profileId = candidate['profileId'];
      const gameSha256 = candidate['gameSha256'];
      const level = candidate['level'];
      if (
        typeof profileId !== 'string' ||
        !profileId.trim() ||
        (gameSha256 !== null && typeof gameSha256 !== 'string') ||
        !isLevel(level)
      ) {
        continue;
      }
      safeOverrides.push({ profileId, gameSha256, level });
    }
  }
  return {
    scope: scope === 'profile' || scope === 'game' ? scope : 'device',
    overrides: safeOverrides,
  };
}

function loadPreferences(): ScopedAssistancePreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? parsePreferences(JSON.parse(raw) as unknown) : { scope: 'device', overrides: [] };
  } catch {
    return { scope: 'device', overrides: [] };
  }
}

@Injectable({ providedIn: 'root' })
export class ScopedAssistancePreferencesService {
  readonly preferences = signal(loadPreferences());

  levelFor(
    profileId: string,
    gameSha256: string,
    fallback: AssistanceLevel,
    preferences = this.preferences(),
  ): AssistanceLevel {
    const { scope, overrides } = preferences;
    if (scope === 'device' || !profileId) return fallback;
    const gameKey = scope === 'game' ? gameSha256 : null;
    if (scope === 'game' && !gameSha256) return fallback;
    return (
      overrides.find((item) => item.profileId === profileId && item.gameSha256 === gameKey)
        ?.level ?? fallback
    );
  }

  setScope(scope: AssistancePreferenceScope): void {
    this.update({ ...this.preferences(), scope });
  }

  saveLevel(profileId: string, gameSha256: string, level: AssistanceLevel): boolean {
    if (!isLevel(level)) return false;
    const { scope, overrides } = this.preferences();
    if (scope === 'device') return false;
    if (!profileId || (scope === 'game' && !gameSha256)) return false;
    const gameKey = scope === 'game' ? gameSha256 : null;
    const next = overrides.filter(
      (item) => !(item.profileId === profileId && item.gameSha256 === gameKey),
    );
    next.push({ profileId, gameSha256: gameKey, level });
    this.update({ scope, overrides: next.slice(-MAX_OVERRIDES) });
    return true;
  }

  private update(preferences: ScopedAssistancePreferences): void {
    this.preferences.set(preferences);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // Preserve the session preference when local storage is unavailable.
    }
  }
}
