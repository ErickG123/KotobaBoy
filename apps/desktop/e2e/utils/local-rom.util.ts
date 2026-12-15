import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { GbaRegion, GbaRomHeader } from '../models/local-rom.model';

export function isLocalRomOptInEnabled(): boolean {
  return process.env['KOTOBABOY_ENABLE_LOCAL_ROM_TESTS'] === '1';
}

export function resolveLocalRomPath(): string | null {
  const fromEnv = process.env['KOTOBABOY_LOCAL_ROM_PATH'];
  if (fromEnv) {
    const resolved = path.resolve(fromEnv);
    return fs.existsSync(resolved) ? resolved : null;
  }
  const repoRoot = path.resolve(__dirname, '../../../..');
  const candidate = path.join(repoRoot, 'firered.gba');
  return fs.existsSync(candidate) ? candidate : null;
}

export function decodeGbaRegion(gameCode: string): GbaRegion {
  const suffix = gameCode.charAt(3).toUpperCase();
  if (suffix === 'E') return 'USA';
  if (suffix === 'J') return 'JPN';
  if (suffix === 'P') return 'EUR';
  return 'UNKNOWN';
}

export function inspectGbaHeader(romPath: string): GbaRomHeader {
  const buf = fs.readFileSync(romPath);
  if (buf.length < 0xc0) {
    throw new Error(`ROM GBA inválida ou truncada (< 0xC0 bytes): ${romPath}`);
  }
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  const title = buf.subarray(0xa0, 0xac).toString('ascii').replace(/\0/g, '').trim();
  const gameCode = buf.subarray(0xac, 0xb0).toString('ascii');
  const makerCode = buf.subarray(0xb0, 0xb2).toString('ascii');
  const version = buf[0xbc] ?? 0;
  const checksum = buf[0xbd] ?? 0;
  let sum = 0;
  for (let i = 0xa0; i <= 0xbc; i++) {
    sum = (sum - (buf[i] ?? 0)) & 0xff;
  }
  const expectedChecksum = (sum - 0x19) & 0xff;

  return {
    fileName: path.basename(romPath),
    sizeBytes: buf.length,
    sha256,
    title,
    gameCode,
    makerCode,
    region: decodeGbaRegion(gameCode),
    version,
    checksum,
    expectedChecksum,
    headerChecksumValid: checksum === expectedChecksum,
    platform: 'gba',
  };
}

export function copyRomToIsolatedDir(sourceRomPath: string, isolatedDir: string): string {
  const romsDir = path.join(isolatedDir, 'local-rom-copy');
  fs.mkdirSync(romsDir, { recursive: true });
  const targetPath = path.join(romsDir, path.basename(sourceRomPath));
  fs.copyFileSync(sourceRomPath, targetPath);
  return targetPath;
}

function resolvePythonExecutable(): string {
  const repoRoot = path.resolve(__dirname, '../../../..');
  const venvPython = path.join(repoRoot, 'services', 'ocr-worker', '.venv', 'Scripts', 'python.exe');
  return fs.existsSync(venvPython) ? venvPython : 'python';
}

export function registerLocalRomInIsolatedDb(
  dbPath: string,
  romPath: string,
  header: GbaRomHeader,
): void {
  const script = [
    'import sqlite3, sys, time',
    'db_path, sha256, platform, rom_path, size_bytes = sys.argv[1:6]',
    'conn = sqlite3.connect(db_path)',
    'conn.execute("INSERT OR REPLACE INTO games (sha256, platform, path, size_bytes, added_at, last_played_at) VALUES (?, ?, ?, ?, ?, ?)", (sha256, platform, rom_path, int(size_bytes), int(time.time()), int(time.time())))',
    'conn.commit()',
    'conn.close()',
  ].join('\n');

  execFileSync(
    resolvePythonExecutable(),
    ['-c', script, dbPath, header.sha256, header.platform, romPath, String(header.sizeBytes)],
    { stdio: 'pipe' },
  );
}
