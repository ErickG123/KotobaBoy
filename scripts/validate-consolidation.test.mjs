import assert from 'node:assert/strict';
import test from 'node:test';
import { validateConsolidationDocument } from './validate-consolidation.mjs';

test('ADV-00-T01: rejects duplicate item ids', () => {
  assert.throws(
    () =>
      validateConsolidationDocument({
        items: [
          { id: 'A', category: 'AUDIT', status: 'PARTIAL', dependencies: [] },
          { id: 'A', category: 'AUDIT', status: 'PARTIAL', dependencies: [] },
        ],
      }),
    /Duplicate item id/,
  );
});

test('ADV-00-T01: rejects missing dependency references', () => {
  assert.throws(
    () =>
      validateConsolidationDocument({
        items: [{ id: 'A', category: 'AUDIT', status: 'PARTIAL', dependencies: ['MISSING'] }],
      }),
    /Invalid dependency reference/,
  );
});

test('ADV-00-T01: rejects dependency cycles', () => {
  assert.throws(
    () =>
      validateConsolidationDocument({
        items: [
          { id: 'A', category: 'AUDIT', status: 'PARTIAL', dependencies: ['B'] },
          { id: 'B', category: 'AUDIT', status: 'PARTIAL', dependencies: ['A'] },
        ],
      }),
    /Dependency cycle detected/,
  );
});

test('ADV-00-T01: rejects VERIFIED without reproducible evidence', () => {
  assert.throws(
    () =>
      validateConsolidationDocument({
        items: [{ id: 'A', category: 'AUDIT', status: 'VERIFIED', dependencies: [], evidence: [] }],
      }),
    /VERIFIED without reproducible evidence/,
  );
});

test('ADV-00-T01: accepts valid acyclic document with evidence', () => {
  const count = validateConsolidationDocument({
    items: [
      { id: 'A', category: 'AUDIT', status: 'VERIFIED', dependencies: [], evidence: ['doc.md'] },
      { id: 'B', category: 'IMPLEMENTATION', status: 'PARTIAL', dependencies: ['A'] },
    ],
  });
  assert.equal(count, 2);
});
