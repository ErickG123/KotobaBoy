import fs from 'node:fs';
import path from 'node:path';

const VALID_CATEGORIES = new Set([
  'IMPLEMENTATION',
  'AUTOMATED_QA',
  'MANUAL_QA',
  'HARDWARE_QA',
  'PERFORMANCE',
  'DATASET',
  'LINGUISTIC_REVIEW',
  'SECURITY',
  'LEGAL',
  'INFRASTRUCTURE',
  'PRODUCT_DECISION',
]);

const VALID_STATUSES = new Set([
  'PENDING',
  'IN_PROGRESS',
  'IMPLEMENTED',
  'AUTOMATED_PASS',
  'MANUAL_PASS',
  'VERIFIED',
  'PARTIAL',
  'FAILED',
  'BLOCKED',
  'NOT_APPLICABLE',
  'DEFERRED_APPROVED',
]);

const statusPath = path.resolve('docs/consolidation/status.json');
const raw = fs.readFileSync(statusPath, 'utf8');
const doc = JSON.parse(raw);

if (!Array.isArray(doc.items) || doc.items.length === 0) {
  throw new Error('docs/consolidation/status.json must contain a non-empty items array.');
}

const seenIds = new Set();
const allIds = new Set(doc.items.map((item) => item.id));

for (const item of doc.items) {
  if (!item.id || typeof item.id !== 'string') {
    throw new Error(`Invalid item id: ${JSON.stringify(item)}`);
  }
  if (seenIds.has(item.id)) {
    throw new Error(`Duplicate item id detected: ${item.id}`);
  }
  seenIds.add(item.id);

  if (!VALID_CATEGORIES.has(item.category)) {
    throw new Error(`Invalid category "${item.category}" on ${item.id}`);
  }
  if (!VALID_STATUSES.has(item.status)) {
    throw new Error(`Invalid status "${item.status}" on ${item.id}`);
  }
  if (!Array.isArray(item.dependencies)) {
    throw new Error(`dependencies must be an array on ${item.id}`);
  }
  for (const dep of item.dependencies) {
    if (!allIds.has(dep)) {
      throw new Error(`Invalid dependency reference "${dep}" on ${item.id}`);
    }
  }
  if (item.status === 'VERIFIED' && (!Array.isArray(item.evidence) || item.evidence.length === 0)) {
    throw new Error(`Item ${item.id} is VERIFIED without reproducible evidence.`);
  }
}

console.log(`Validated ${doc.items.length} consolidation items cleanly.`);
