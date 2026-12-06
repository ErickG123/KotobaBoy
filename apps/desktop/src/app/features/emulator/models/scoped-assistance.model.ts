import type { AssistanceLevel } from '../../../shared/models/preferences.model';

export type AssistancePreferenceScope = 'device' | 'profile' | 'game';

export interface ScopedAssistanceOverride {
  profileId: string;
  gameSha256: string | null;
  level: AssistanceLevel;
}

export interface ScopedAssistancePreferences {
  scope: AssistancePreferenceScope;
  overrides: ScopedAssistanceOverride[];
}
