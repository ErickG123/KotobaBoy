import type { MobileStudyState } from '../models/mobile-study.model';
import { MAX_STORED_BYTES } from './mobile-study.constant';
import { validateMobileStudyState } from './mobile-study-validation.util';

export function createEmptyMobileStudyState(deviceId: string): MobileStudyState {
  return {
    schemaVersion: 1,
    deviceId,
    cards: [],
    reviewEvents: [],
    vocabulary: [],
    history: [],
  };
}

export function serializeMobileStudyState(state: MobileStudyState): string {
  const json = JSON.stringify(validateMobileStudyState(state));
  if (new TextEncoder().encode(json).byteLength > MAX_STORED_BYTES) {
    throw new Error('O armazenamento local do companion atingiu 4 MiB.');
  }
  return json;
}
export function parseMobileStudyState(json: string): MobileStudyState {
  if (new TextEncoder().encode(json).byteLength > MAX_STORED_BYTES) {
    throw new Error('Os dados locais do companion excedem 4 MiB.');
  }
  return validateMobileStudyState(JSON.parse(json) as unknown);
}

export { MOBILE_DEVICE_STORAGE_KEY, MOBILE_STUDY_STORAGE_KEY } from './mobile-study.constant';
