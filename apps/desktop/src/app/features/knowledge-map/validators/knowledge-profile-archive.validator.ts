import type { KnowledgeProfileArchive } from '../models/knowledge-map.model';

const itemTypes: readonly string[] = ['lexeme', 'kanji', 'grammar'];
const dimensions: readonly string[] = [
  'recognition',
  'meaning',
  'reading',
  'sentenceUse',
  'retention',
  'writing',
];
const eventTypes: readonly string[] = [
  'exposure',
  'lookup',
  'reveal',
  'answer',
  'review',
  'selfAssessment',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isBoundedString(value: unknown, maximum: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= maximum;
}

function isOptionalString(value: unknown, maximum: number): value is string | null {
  return value === null || (typeof value === 'string' && value.length <= maximum);
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function isLearningProfileSettings(value: unknown): boolean {
  if (!isRecord(value) || !isRecord(value['assessmentPolicy'])) return false;
  const timezone = value['timezone'];
  const policy = value['assessmentPolicy'];
  if (
    !isBoundedString(timezone, 128) ||
    !['qualitative-v1', 'qualitative-custom-v1'].includes(String(policy['version'])) ||
    typeof policy['minimumEvidence'] !== 'number' ||
    !Number.isSafeInteger(policy['minimumEvidence']) ||
    policy['minimumEvidence'] < 1 ||
    policy['minimumEvidence'] > 100 ||
    typeof policy['recognizedThresholdMilli'] !== 'number' ||
    !Number.isSafeInteger(policy['recognizedThresholdMilli']) ||
    policy['recognizedThresholdMilli'] < 1 ||
    policy['recognizedThresholdMilli'] > 1000 ||
    typeof policy['consolidatedThresholdMilli'] !== 'number' ||
    !Number.isSafeInteger(policy['consolidatedThresholdMilli']) ||
    policy['consolidatedThresholdMilli'] < policy['recognizedThresholdMilli'] ||
    policy['consolidatedThresholdMilli'] > 1000
  ) {
    return false;
  }
  const usesDefaultPolicy =
    policy['minimumEvidence'] === 3 &&
    policy['recognizedThresholdMilli'] === 500 &&
    policy['consolidatedThresholdMilli'] === 800;
  if (policy['version'] !== (usesDefaultPolicy ? 'qualitative-v1' : 'qualitative-custom-v1')) {
    return false;
  }
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

export function isKnowledgeProfileArchive(value: unknown): value is KnowledgeProfileArchive {
  if (!isRecord(value) || value['formatVersion'] !== 1 || !isRecord(value['profile'])) return false;
  const profile = value['profile'];
  if (
    !isBoundedString(profile['id'], 64) ||
    !/^[a-zA-Z0-9-]+$/.test(profile['id']) ||
    !isBoundedString(profile['name'], 80) ||
    profile['name'].trim().length === 0 ||
    !isPositiveInteger(profile['createdAt']) ||
    !Array.isArray(value['evidence']) ||
    value['evidence'].length > 10_000
  ) {
    return false;
  }
  if (value['settings'] !== undefined && !isLearningProfileSettings(value['settings']))
    return false;

  const eventIds = new Set<string>();
  return value['evidence'].every((entry: unknown) => {
    if (!isRecord(entry) || !isRecord(entry['item'])) return false;
    const item = entry['item'];
    const eventType = entry['eventType'];
    const correct = entry['correct'];
    const gameSha256 = entry['gameSha256'];
    const dialogId = entry['dialogId'];
    const eventId = entry['eventId'];
    if (
      !isBoundedString(eventId, 128) ||
      !/^[a-zA-Z0-9-]+$/.test(eventId) ||
      eventIds.has(eventId) ||
      entry['profileId'] !== profile['id'] ||
      typeof item['itemType'] !== 'string' ||
      !itemTypes.includes(item['itemType']) ||
      !isBoundedString(item['lemma'], 100) ||
      !isOptionalString(item['reading'], 100) ||
      !isOptionalString(item['senseKey'], 100) ||
      typeof entry['dimension'] !== 'string' ||
      !dimensions.includes(entry['dimension']) ||
      typeof eventType !== 'string' ||
      !eventTypes.includes(eventType) ||
      !(correct === null || typeof correct === 'boolean') ||
      ['answer', 'review', 'selfAssessment'].includes(String(eventType)) !== (correct !== null) ||
      !(
        gameSha256 === null ||
        (typeof gameSha256 === 'string' && /^[a-fA-F0-9]{64}$/.test(gameSha256))
      ) ||
      !(
        dialogId === null ||
        (typeof dialogId === 'number' && Number.isSafeInteger(dialogId) && dialogId > 0)
      ) ||
      (dialogId !== null && gameSha256 === null) ||
      !isPositiveInteger(entry['occurredAt']) ||
      !(entry['excludedAt'] === null || isPositiveInteger(entry['excludedAt']))
    ) {
      return false;
    }
    eventIds.add(eventId);
    return true;
  });
}
