import { Injectable, signal } from '@angular/core';
import type {
  AssistanceLevel,
  AssistanceMode,
  JlptTarget,
} from '../../../shared/models/preferences.model';
import type {
  AssistancePreferenceScope,
  AssistancePreferenceFallbacks,
  ScopedAssistanceOverride,
  ScopedAssistancePreferences,
} from '../models/scoped-assistance.model';
import { isAssistanceMode, isJlptTarget } from '../utils/assistance-mode.util';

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
      const mode = candidate['mode'];
      const jlptTarget = candidate['jlptTarget'];
      if (
        typeof profileId !== 'string' ||
        !profileId.trim() ||
        (gameSha256 !== null && typeof gameSha256 !== 'string') ||
        !isLevel(level)
      ) {
        continue;
      }
      safeOverrides.push({
        profileId,
        gameSha256,
        level,
        mode: typeof mode === 'string' && isAssistanceMode(mode) ? mode : 'manual',
        jlptTarget: typeof jlptTarget === 'string' && isJlptTarget(jlptTarget) ? jlptTarget : 'N5',
      });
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

  modeFor(
    profileId: string,
    gameSha256: string,
    fallback: AssistanceMode,
    preferences = this.preferences(),
  ): AssistanceMode {
    const override = this.findOverride(profileId, gameSha256, preferences);
    return override?.mode ?? fallback;
  }

  jlptTargetFor(
    profileId: string,
    gameSha256: string,
    fallback: JlptTarget,
    preferences = this.preferences(),
  ): JlptTarget {
    const override = this.findOverride(profileId, gameSha256, preferences);
    return override?.jlptTarget ?? fallback;
  }

  setScope(scope: AssistancePreferenceScope): void {
    this.update({ ...this.preferences(), scope });
  }

  saveLevel(
    profileId: string,
    gameSha256: string,
    level: AssistanceLevel,
    fallback: AssistancePreferenceFallbacks,
  ): boolean {
    if (!isLevel(level)) return false;
    return this.saveOverride(profileId, gameSha256, { level }, fallback);
  }

  saveMode(
    profileId: string,
    gameSha256: string,
    mode: AssistanceMode,
    fallback: AssistancePreferenceFallbacks,
  ): boolean {
    if (!isAssistanceMode(mode)) return false;
    return this.saveOverride(profileId, gameSha256, { mode }, fallback);
  }

  saveJlptTarget(
    profileId: string,
    gameSha256: string,
    target: JlptTarget,
    fallback: AssistancePreferenceFallbacks,
  ): boolean {
    if (!isJlptTarget(target)) return false;
    return this.saveOverride(profileId, gameSha256, { jlptTarget: target }, fallback);
  }

  private saveOverride(
    profileId: string,
    gameSha256: string,
    update: Partial<ScopedAssistanceOverride>,
    fallback: AssistancePreferenceFallbacks,
  ): boolean {
    const { scope, overrides } = this.preferences();
    if (scope === 'device') return false;
    if (!profileId || (scope === 'game' && !gameSha256)) return false;
    const gameKey = scope === 'game' ? gameSha256 : null;
    const existing = overrides.find(
      (item) => item.profileId === profileId && item.gameSha256 === gameKey,
    );
    const next = overrides.filter(
      (item) => !(item.profileId === profileId && item.gameSha256 === gameKey),
    );
    next.push({
      profileId,
      gameSha256: gameKey,
      level: update.level ?? existing?.level ?? fallback.level,
      mode: update.mode ?? existing?.mode ?? fallback.mode,
      jlptTarget: update.jlptTarget ?? existing?.jlptTarget ?? fallback.jlptTarget,
    });
    this.update({ scope, overrides: next.slice(-MAX_OVERRIDES) });
    return true;
  }

  private findOverride(
    profileId: string,
    gameSha256: string,
    preferences: ScopedAssistancePreferences,
  ): ScopedAssistanceOverride | undefined {
    if (preferences.scope === 'device' || !profileId) return undefined;
    const gameKey = preferences.scope === 'game' ? gameSha256 : null;
    if (preferences.scope === 'game' && !gameSha256) return undefined;
    return preferences.overrides.find(
      (item) => item.profileId === profileId && item.gameSha256 === gameKey,
    );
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
