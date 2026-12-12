import type {
  AssistanceLevel,
  AssistanceMode,
  JlptTarget,
} from '../../../shared/models/preferences.model';

export type AssistancePreferenceScope = 'device' | 'profile' | 'game';

export interface ScopedAssistanceOverride {
  profileId: string;
  gameSha256: string | null;
  level: AssistanceLevel;
  mode: AssistanceMode;
  jlptTarget: JlptTarget;
}

export interface ScopedAssistancePreferences {
  scope: AssistancePreferenceScope;
  overrides: ScopedAssistanceOverride[];
}

export type AssistancePreferenceFallbacks = Pick<
  ScopedAssistanceOverride,
  'level' | 'mode' | 'jlptTarget'
>;
