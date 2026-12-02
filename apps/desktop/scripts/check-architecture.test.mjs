import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { analyzeArchitecture, inspectHtml, inspectSource } from './check-architecture.mjs';

test('detects inline Angular template and styles using the TypeScript AST', () => {
  const result = inspectSource(
    'sample.component.ts',
    `
    @Component({ template: '<p>inline</p>', styles: ['p { color: red; }'] })
    export class SampleComponent {}
  `,
  );
  assert.deepEqual(
    result.diagnostics.map(({ code }) => code),
    ['ARCH-001', 'ARCH-002'],
  );
});

test('requires interfaces in production code to live in model files', () => {
  assert.equal(
    inspectSource('feature/service.ts', 'export interface Result {}').diagnostics[0]?.code,
    'ARCH-003',
  );
  assert.equal(
    inspectSource('feature/component.ts', 'interface Props {}').diagnostics[0]?.code,
    'ARCH-003',
  );
  assert.equal(
    inspectSource('feature/models/result.model.ts', 'export interface Result {}').diagnostics
      .length,
    0,
  );
});

test('allows declaration files and test fixtures to declare interfaces', () => {
  assert.equal(inspectSource('ambient.d.ts', 'interface WindowContract {}').diagnostics.length, 0);
  assert.equal(
    inspectSource('feature/service.spec.ts', 'interface TestContract {}').diagnostics.length,
    0,
  );
});

test('detects direct native API imports from Angular source', () => {
  const result = inspectSource(
    'feature/page.page.ts',
    "import { invoke } from '@tauri-apps/api/core'; @Component({ templateUrl: './page.html' }) class Page {}",
  );
  assert.ok(result.diagnostics.some(({ code }) => code === 'ARCH-006'));
});

test('checks semantic component suffixes and external asset naming', () => {
  const result = inspectSource(
    'feature/broken.ts',
    "@Component({ templateUrl: './broken.html', styleUrl: './broken.css' }) class Broken {}",
  );
  assert.ok(result.diagnostics.some(({ code }) => code === 'ARCH-009'));
  assert.equal(result.diagnostics.filter(({ code }) => code === 'ARCH-010').length, 2);
  assert.ok(
    inspectSource(
      'feature/empty.component.ts',
      '@Component({ selector: "kb-empty" }) class Empty {}',
    ).diagnostics.some(({ code }) => code === 'ARCH-001'),
  );
});

test('detects forbidden layer imports and circular dependencies', (context) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kotobaboy-architecture-'));
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const fixtures = new Map([
    ['shared/item.ts', "import { Feature } from '../features/a/a'; export class Item {}"],
    ['features/a/a.ts', "import { Other } from '../b/b'; export class Feature {}"],
    ['features/b/b.ts', "import { Feature } from '../a/a'; export class Other {}"],
  ]);
  for (const [relativeFile, content] of fixtures) {
    const file = path.join(root, relativeFile);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content, 'utf8');
  }
  const result = analyzeArchitecture(root);
  assert.ok(result.diagnostics.some(({ code }) => code === 'ARCH-004'));
  assert.ok(result.diagnostics.some(({ code }) => code === 'ARCH-005'));
});

test('allows a documented public feature API while private imports remain restricted', (context) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kotobaboy-public-api-'));
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const fixtures = new Map([
    ['features/a/page.page.ts', "import { Contract } from '../b/public-api'; export class Page {}"],
    ['features/b/public-api.ts', "export type { Contract } from './models/contract.model';"],
    ['features/b/models/contract.model.ts', 'export interface Contract {}'],
  ]);
  for (const [relativeFile, content] of fixtures) {
    const file = path.join(root, relativeFile);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content, 'utf8');
  }
  const result = analyzeArchitecture(root);
  assert.equal(result.diagnostics.filter(({ code }) => code === 'ARCH-004').length, 0);
});

test('checks interfaces nested in namespaces', () => {
  const result = inspectSource(
    'feature/service.ts',
    'namespace Contracts { export interface Result {} }',
  );
  assert.equal(result.diagnostics[0]?.code, 'ARCH-003');
});

test('rejects static inline styles while allowing dynamic style bindings', () => {
  const diagnostics = inspectHtml(
    'page.html',
    '<div style="color:red"></div><div [style.width.px]="width()"></div>',
  );
  assert.equal(diagnostics.length, 1);
  assert.equal(diagnostics[0]?.code, 'ARCH-008');
});
