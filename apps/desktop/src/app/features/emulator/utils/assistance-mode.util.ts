import type {
  AssistanceLevel,
  AssistanceMode,
  JlptTarget,
} from '../../../shared/models/preferences.model';
import type { JapaneseTokenSummary } from '../models/japanese-analysis.model';

export function isAssistanceMode(value: string): value is AssistanceMode {
  return (
    value === 'manual' ||
    value === 'assisted' ||
    value === 'immersion' ||
    value === 'study' ||
    value === 'jlpt'
  );
}

export function isJlptTarget(value: string): value is JlptTarget {
  return value === 'N5' || value === 'N4' || value === 'N3' || value === 'N2' || value === 'N1';
}

export function tokenMatchesAssistanceMode(
  token: JapaneseTokenSummary,
  mode: AssistanceMode,
  target: JlptTarget,
): boolean {
  return mode !== 'jlpt' || token.estimatedJlpt?.toUpperCase() === target;
}

export function shouldAutoRevealReading(
  mode: AssistanceMode,
  level: AssistanceLevel,
  target: JlptTarget,
  token: JapaneseTokenSummary,
  adaptiveEnabled: boolean,
  adaptiveNeed: boolean | null,
): boolean {
  if (level < 2) return false;
  if (mode === 'manual') return false;
  if (mode === 'assisted') return adaptiveEnabled && adaptiveNeed === true;
  if (mode === 'jlpt') return token.estimatedJlpt?.toUpperCase() === target;
  return true;
}
