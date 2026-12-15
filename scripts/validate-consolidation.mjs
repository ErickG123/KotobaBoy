import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
  'AUDIT',
]);

const VALID_STATUSES = new Set([
  'PENDING',
  'PENDING_AUDIT',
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
  'EXISTING_VERIFIED',
  'EXISTING_UNVERIFIED',
  'MISSING',
]);

export function validateConsolidationDocument(doc) {
  if (!doc || !Array.isArray(doc.items) || doc.items.length === 0) {
    throw new Error('Consolidation document must contain a non-empty items array.');
  }

  const seenIds = new Set();
  const byId = new Map();

  for (const item of doc.items) {
    if (!item.id || typeof item.id !== 'string') {
      throw new Error(`Invalid item id: ${JSON.stringify(item)}`);
    }
    if (seenIds.has(item.id)) {
      throw new Error(`Duplicate item id detected: ${item.id}`);
    }
    seenIds.add(item.id);
    byId.set(item.id, item);

    const status = item.status ?? item.state;
    if (!VALID_CATEGORIES.has(item.category)) {
      throw new Error(`Invalid category "${item.category}" on ${item.id}`);
    }
    if (!VALID_STATUSES.has(status)) {
      throw new Error(`Invalid status "${status}" on ${item.id}`);
    }
    if (!Array.isArray(item.dependencies)) {
      throw new Error(`dependencies must be an array on ${item.id}`);
    }
    const evidenceList = item.evidence ?? item.evidenceRefs;
    if (status === 'VERIFIED' && (!Array.isArray(evidenceList) || evidenceList.length === 0)) {
      throw new Error(`Item ${item.id} is VERIFIED without reproducible evidence.`);
    }
  }

  for (const item of doc.items) {
    for (const dep of item.dependencies) {
      if (!byId.has(dep)) {
        throw new Error(`Invalid dependency reference "${dep}" on ${item.id}`);
      }
    }
  }

  // 3-color DFS cycle detection
  const visitState = new Map();
  function dfs(id, trail) {
    const state = visitState.get(id) ?? 0;
    if (state === 1) {
      throw new Error(`Dependency cycle detected: ${[...trail, id].join(' -> ')}`);
    }
    if (state === 2) return;
    visitState.set(id, 1);
    const node = byId.get(id);
    for (const dep of node.dependencies) {
      dfs(dep, [...trail, id]);
    }
    visitState.set(id, 2);
  }

  for (const item of doc.items) {
    if ((visitState.get(item.id) ?? 0) === 0) {
      dfs(item.id, []);
    }
  }

  return doc.items.length;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const files = ['docs/consolidation/status.json', 'docs/consolidation/adv-status.json'];
  for (const rel of files) {
    const full = path.resolve(rel);
    if (!fs.existsSync(full)) continue;
    const doc = JSON.parse(fs.readFileSync(full, 'utf8'));
    const count = validateConsolidationDocument(doc);
    console.log(`Validated ${count} items in ${rel} cleanly.`);
  }
}
