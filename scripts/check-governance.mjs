import fs from 'node:fs';
import path from 'node:path';

const repoRoot = path.resolve(import.meta.dirname, '..');

function assertExists(relPath) {
  const full = path.join(repoRoot, relPath);
  if (!fs.existsSync(full)) {
    throw new Error(`Missing required governance file: ${relPath}`);
  }
  return full;
}

function validateMarkdownLinks(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  const dir = path.dirname(filePath);
  const linkRegex = /\[[^\]]+\]\(([^)]+)\)/g;
  for (const match of content.matchAll(linkRegex)) {
    const rawTarget = match[1].trim();
    if (
      rawTarget.startsWith('http://') ||
      rawTarget.startsWith('https://') ||
      rawTarget.startsWith('#')
    ) {
      continue;
    }
    const cleanTarget = rawTarget.split('#')[0];
    if (!cleanTarget) continue;
    const resolved = path.resolve(dir, cleanTarget);
    if (!fs.existsSync(resolved)) {
      throw new Error(
        `Broken link in ${path.relative(repoRoot, filePath)}: ${rawTarget}`,
      );
    }
  }
}

function validateSkills() {
  const skillsDir = assertExists('.agents/skills');
  const entries = fs.readdirSync(skillsDir, { withFileTypes: true });
  const seenNames = new Set();

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const skillFile = path.join(skillsDir, entry.name, 'SKILL.md');
    if (!fs.existsSync(skillFile)) {
      throw new Error(`Skill directory ${entry.name} is missing SKILL.md`);
    }
    const content = fs.readFileSync(skillFile, 'utf8');
    const fmMatch = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!fmMatch) {
      throw new Error(`Skill ${entry.name}/SKILL.md is missing YAML frontmatter`);
    }
    const fm = fmMatch[1];
    const nameMatch = fm.match(/^name:\s*(.+)$/m);
    const descMatch = fm.match(/^description:\s*(.+)$/m);
    if (!nameMatch || !descMatch) {
      throw new Error(
        `Skill ${entry.name}/SKILL.md must declare both name and description in frontmatter`,
      );
    }
    const skillName = nameMatch[1].trim();
    if (seenNames.has(skillName)) {
      throw new Error(`Duplicate skill name detected: ${skillName}`);
    }
    seenNames.add(skillName);
    validateMarkdownLinks(skillFile);
  }
  return seenNames.size;
}

function validateRootAgentsCommands(rootAgentsPath) {
  const pkg = JSON.parse(
    fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'),
  );
  const scripts = pkg.scripts ?? {};
  const content = fs.readFileSync(rootAgentsPath, 'utf8');
  const cmdRegex = /npm run ([a-zA-Z0-9:_-]+)/g;
  for (const match of content.matchAll(cmdRegex)) {
    const scriptName = match[1];
    if (!Object.prototype.hasOwnProperty.call(scripts, scriptName)) {
      throw new Error(
        `AGENTS.md references unknown root npm script: npm run ${scriptName}`,
      );
    }
  }
}

const requiredFiles = [
  'AGENTS.md',
  '.agents/README.md',
  '.agents/rules/angular.md',
  '.agents/rules/rust.md',
  '.agents/rules/runtime-and-ffi.md',
  '.agents/rules/security-and-git.md',
  '.agents/rules/testing.md',
  '.agents/rules/playwright.md',
  '.agents/workflows/feature-implementation.md',
  '.agents/workflows/bugfix.md',
  '.agents/workflows/quality-assurance.md',
  'apps/desktop/AGENTS.md',
  'apps/desktop/src-tauri/AGENTS.md',
  'crates/AGENTS.md',
  'docs/architecture/development-governance.md',
];

for (const rel of requiredFiles) {
  const full = assertExists(rel);
  validateMarkdownLinks(full);
}

validateRootAgentsCommands(path.join(repoRoot, 'AGENTS.md'));
const skillCount = validateSkills();

console.log(
  `Governance check passed (${requiredFiles.length} governance docs, ${skillCount} skills verified).`,
);
