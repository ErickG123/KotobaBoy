import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseTemplate } from '@angular/compiler';
import ts from 'typescript';

const SCRIPT_DIRECTORY = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_SOURCE_ROOT = path.resolve(SCRIPT_DIRECTORY, '../src/app');
const SOURCE_EXTENSIONS = ['.ts', '.tsx'];

function lineOf(sourceFile, node) {
  return sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
}

export function inspectSource(fileName, text) {
  const normalizedName = fileName.replaceAll('\\', '/');
  const sourceFile = ts.createSourceFile(
    normalizedName,
    text,
    ts.ScriptTarget.Latest,
    true,
    normalizedName.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const diagnostics = [];
  const nativeImports = [];
  const isDeclarationFile = normalizedName.endsWith('.d.ts');
  const isTestFile = /(?:\.spec|\.test)\.tsx?$/.test(normalizedName);
  const isGenerated = /(?:^|\/)(?:generated|gen)\//.test(normalizedName);
  const isModelFile = normalizedName.endsWith('.model.ts');
  let isComponent = false;
  let componentTemplateUrl;
  let componentStyleUrl;
  let hasInlineTemplate = false;

  const report = (code, line, description, guidance) => {
    diagnostics.push({ file: normalizedName, line, code, description, guidance });
  };

  function visit(node) {
    if (
      ts.isInterfaceDeclaration(node) &&
      !isDeclarationFile &&
      !isTestFile &&
      !isGenerated &&
      !isModelFile
    ) {
      report(
        'ARCH-003',
        lineOf(sourceFile, node),
        `Interface ${node.name.text} is outside a .model.ts file`,
        `Move ${node.name.text} to a domain-local .model.ts file.`,
      );
    }

    if (ts.isDecorator(node) && ts.isCallExpression(node.expression)) {
      const expression = node.expression.expression;
      if (ts.isIdentifier(expression) && expression.text === 'Component') {
        isComponent = true;
        const config = node.expression.arguments[0];
        if (config && ts.isObjectLiteralExpression(config)) {
          for (const property of config.properties) {
            if (!ts.isPropertyAssignment(property)) continue;
            const name = property.name.getText(sourceFile).replaceAll(/["']/g, '');
            if (name === 'template') {
              hasInlineTemplate = true;
              report(
                'ARCH-001',
                lineOf(sourceFile, property),
                'Inline component template',
                `Move the template to a sibling .component.html or .page.html file.`,
              );
            }
            if (name === 'templateUrl' && ts.isStringLiteralLike(property.initializer)) {
              componentTemplateUrl = property.initializer.text;
            }
            if (
              (name === 'styleUrl' || name === 'styleUrls') &&
              ts.isStringLiteralLike(property.initializer)
            ) {
              componentStyleUrl = property.initializer.text;
            }
            if ((name === 'styles' || name === 'style') && property.initializer) {
              report(
                'ARCH-002',
                lineOf(sourceFile, property),
                'Inline component styles',
                `Move component styles to a sibling .component.scss or .page.scss file.`,
              );
            }
          }
        }
      }
    }

    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const specifier = node.moduleSpecifier.text;
      if (specifier.startsWith('@tauri-apps/')) nativeImports.push(node);
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  if (isComponent) {
    if (!hasInlineTemplate && !componentTemplateUrl) {
      report(
        'ARCH-001',
        1,
        'Angular component has no external template',
        'Add a sibling .component.html or .page.html file and reference it with templateUrl.',
      );
    }
    if (!isTestFile && !isDeclarationFile && !isGenerated) {
      const isPage = normalizedName.endsWith('.page.ts');
      const expectedHtml = isPage ? '.page.html' : '.component.html';
      const expectedScss = isPage ? '.page.scss' : '.component.scss';
      if (!isPage && !normalizedName.endsWith('.component.ts')) {
        report(
          'ARCH-009',
          1,
          'Angular component file does not use a semantic component or page suffix',
          'Use .component.ts for reusable UI or .page.ts for a routed page.',
        );
      }
      if (componentTemplateUrl && !componentTemplateUrl.endsWith(expectedHtml)) {
        report(
          'ARCH-010',
          1,
          `External template must use ${expectedHtml}`,
          'Keep the template name aligned with the component/page TypeScript file.',
        );
      }
      if (componentStyleUrl && !componentStyleUrl.endsWith(expectedScss)) {
        report(
          'ARCH-010',
          1,
          `External styles must use ${expectedScss}`,
          'Keep component styles in the matching SCSS file.',
        );
      }
    }
    for (const node of nativeImports) {
      report(
        'ARCH-006',
        lineOf(sourceFile, node),
        'Angular component imports the native Tauri API directly',
        'Route native API access through a core service or feature adapter.',
      );
    }
  }
  return { diagnostics, isComponent };
}

export function inspectHtml(fileName, text) {
  const normalizedName = fileName.replaceAll('\\', '/');
  const parsed = parseTemplate(text, normalizedName, { preserveWhitespaces: true });
  const diagnostics = [];
  if (parsed.errors?.length) {
    for (const error of parsed.errors) {
      diagnostics.push({
        file: normalizedName,
        line: error.span.start.line + 1,
        code: 'ARCH-007',
        description: `Invalid Angular template: ${error.msg}`,
        guidance: 'Fix the Angular template parse error.',
      });
    }
  }
  const pending = [...parsed.nodes];
  while (pending.length) {
    const node = pending.pop();
    if (!node || typeof node !== 'object') continue;
    if ('attributes' in node && Array.isArray(node.attributes)) {
      for (const attribute of node.attributes) {
        if (attribute.name === 'style') {
          diagnostics.push({
            file: normalizedName,
            line: attribute.sourceSpan.start.line + 1,
            code: 'ARCH-008',
            description: 'Static inline style attribute in Angular template',
            guidance:
              'Move visual styles to a component SCSS file. Keep a documented style binding only for computed runtime values.',
          });
        }
      }
    }
    if ('children' in node && Array.isArray(node.children)) pending.push(...node.children);
    if ('branches' in node && Array.isArray(node.branches)) {
      for (const branch of node.branches) {
        if (
          branch &&
          typeof branch === 'object' &&
          'children' in branch &&
          Array.isArray(branch.children)
        ) {
          pending.push(...branch.children);
        }
      }
    }
    if ('cases' in node && Array.isArray(node.cases)) {
      for (const branch of node.cases) {
        if (
          branch &&
          typeof branch === 'object' &&
          'children' in branch &&
          Array.isArray(branch.children)
        ) {
          pending.push(...branch.children);
        }
      }
    }
  }
  return diagnostics;
}

function collectTypeScriptFiles(rootDirectory) {
  const files = [];
  const pending = [rootDirectory];
  while (pending.length > 0) {
    const current = pending.pop();
    if (!current) continue;
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (!['node_modules', 'dist', 'coverage'].includes(entry.name)) pending.push(fullPath);
      } else if (SOURCE_EXTENSIONS.some((extension) => fullPath.endsWith(extension))) {
        files.push(fullPath);
      }
    }
  }
  return files.sort();
}

function resolveLocalImport(fromFile, specifier, knownFiles) {
  if (!specifier.startsWith('.')) return undefined;
  const base = path.resolve(path.dirname(fromFile), specifier);
  const candidates = [base, ...SOURCE_EXTENSIONS.map((extension) => `${base}${extension}`)];
  return candidates.find((candidate) => knownFiles.has(candidate));
}

export function analyzeArchitecture(sourceRoot = DEFAULT_SOURCE_ROOT) {
  const files = collectTypeScriptFiles(sourceRoot);
  const knownFiles = new Set(files);
  const diagnostics = [];
  const graph = new Map();

  function collectHtml(directory) {
    const htmlFiles = [];
    const directories = [directory];
    while (directories.length) {
      const current = directories.pop();
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        const fullPath = path.join(current, entry.name);
        if (entry.isDirectory()) {
          if (!['node_modules', 'dist', 'coverage'].includes(entry.name))
            directories.push(fullPath);
        } else if (fullPath.endsWith('.html')) htmlFiles.push(fullPath);
      }
    }
    return htmlFiles;
  }

  for (const file of collectHtml(sourceRoot)) {
    const relativeFile = path.relative(sourceRoot, file).replaceAll('\\', '/');
    diagnostics.push(...inspectHtml(relativeFile, fs.readFileSync(file, 'utf8')));
  }

  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    const sourceFile = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    const relativeFile = path.relative(sourceRoot, file).replaceAll('\\', '/');
    const fileDiagnostics = inspectSource(relativeFile, text).diagnostics;
    diagnostics.push(...fileDiagnostics);

    const imports = [];
    function visitImports(node) {
      if (
        (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
        node.moduleSpecifier &&
        ts.isStringLiteral(node.moduleSpecifier)
      ) {
        imports.push({ specifier: node.moduleSpecifier.text, node });
      } else if (
        ts.isCallExpression(node) &&
        node.expression.kind === ts.SyntaxKind.ImportKeyword &&
        node.arguments.length === 1 &&
        ts.isStringLiteral(node.arguments[0])
      ) {
        imports.push({ specifier: node.arguments[0].text, node });
      }
      ts.forEachChild(node, visitImports);
    }
    visitImports(sourceFile);

    const targets = [];
    const sourceSegments = relativeFile.split('/');
    const sourceFeatureIndex = sourceSegments.indexOf('features');
    for (const item of imports) {
      const target = resolveLocalImport(file, item.specifier, knownFiles);
      if (!target) continue;
      const targetRelative = path.relative(sourceRoot, target).replaceAll('\\', '/');
      const targetSegments = targetRelative.split('/');
      const targetFeatureIndex = targetSegments.indexOf('features');
      const importsPublicFeatureApi =
        targetSegments.includes('public') || path.basename(targetRelative) === 'public-api.ts';
      const sourceLayer = sourceSegments[0];
      const targetLayer = targetSegments[0];
      let violation;

      if (sourceLayer === 'shared' && ['core', 'features'].includes(targetLayer)) {
        violation = `shared depends on ${targetLayer}`;
      } else if (sourceLayer === 'core' && targetLayer === 'features') {
        violation = 'core depends on features';
      } else if (
        sourceFeatureIndex >= 0 &&
        targetFeatureIndex >= 0 &&
        sourceSegments[sourceFeatureIndex + 1] !== targetSegments[targetFeatureIndex + 1] &&
        !importsPublicFeatureApi
      ) {
        violation = 'feature imports another feature directly';
      }

      if (violation) {
        const line = lineOf(sourceFile, item.node);
        diagnostics.push({
          file: relativeFile,
          line,
          code: 'ARCH-004',
          description: `Forbidden dependency: ${violation} (${targetRelative})`,
          guidance:
            'Move shared contracts to a stable public boundary or coordinate through an app-level facade.',
        });
      }
      targets.push(target);
    }
    graph.set(file, targets);
  }

  const visited = new Set();
  const active = new Set();
  const stack = [];
  const reportedCycles = new Set();
  function visit(file) {
    if (active.has(file)) {
      const start = stack.indexOf(file);
      const cycle = [...stack.slice(start), file];
      const canonical = cycle
        .slice(0, -1)
        .map((entry) => path.relative(sourceRoot, entry).replaceAll('\\', '/'))
        .sort()
        .join('|');
      if (!reportedCycles.has(canonical)) {
        reportedCycles.add(canonical);
        diagnostics.push({
          file: path.relative(sourceRoot, file).replaceAll('\\', '/'),
          line: 1,
          code: 'ARCH-005',
          description: `Circular dependency: ${cycle.map((entry) => path.relative(sourceRoot, entry).replaceAll('\\', '/')).join(' -> ')}`,
          guidance:
            'Break the cycle by moving contracts to a lower-level model or public boundary.',
        });
      }
      return;
    }
    if (visited.has(file)) return;
    visited.add(file);
    active.add(file);
    stack.push(file);
    for (const dependency of graph.get(file) ?? []) visit(dependency);
    stack.pop();
    active.delete(file);
  }
  for (const file of files) visit(file);

  return { files, diagnostics };
}

function formatDiagnostic(diagnostic) {
  return `${diagnostic.code}: ${diagnostic.description}\n  ${diagnostic.file}:${diagnostic.line}\n  ${diagnostic.guidance}`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = analyzeArchitecture(
    process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_SOURCE_ROOT,
  );
  if (result.diagnostics.length === 0) {
    console.log(`Architecture check passed (${result.files.length} TypeScript files).`);
  } else {
    console.error(result.diagnostics.map(formatDiagnostic).join('\n\n'));
    console.error(
      `\n${result.diagnostics.length} architecture violation(s) across ${result.files.length} TypeScript files.`,
    );
    process.exitCode = 1;
  }
}
