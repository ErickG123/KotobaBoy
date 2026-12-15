import { test as base, chromium, expect, type Browser, type Page } from '@playwright/test';
import { spawn, spawnSync, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

export interface DesktopProcessFixtures {
  desktopApp: {
    page: Page;
    appDataDir: string;
    cdpEndpoint: string;
    logs: () => { stdout: string; stderr: string };
  };
}

async function allocateFreePort(): Promise<number> {
  return await new Promise<number>((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        server.close();
        reject(new Error('Failed to allocate free TCP port for WebView2 CDP'));
        return;
      }
      const { port } = address;
      server.close((closeErr) => {
        if (closeErr) reject(closeErr);
        else resolve(port);
      });
    });
  });
}

function resolveDesktopBinary(): string {
  const fromEnv = process.env['KOTOBABOY_DESKTOP_BIN'];
  if (fromEnv && fs.existsSync(fromEnv)) {
    return fromEnv;
  }
  const repoRoot = path.resolve(__dirname, '../../../..');
  const candidates = [
    path.join(repoRoot, 'target', 'release', 'kotobaboy-desktop.exe'),
    path.join(repoRoot, 'target', 'debug', 'kotobaboy-desktop.exe'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error(
    `Desktop binary not found. Checked: ${candidates.join(', ')}. Build with 'cargo build -p kotobaboy-desktop --release --locked'.`,
  );
}

async function waitForCdpReady(
  endpoint: string,
  child: ChildProcessWithoutNullStreams,
  timeoutMs: number,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Desktop process exited early with code ${child.exitCode}`);
    }
    try {
      const response = await fetch(`${endpoint}/json/version`);
      if (response.ok) {
        return;
      }
    } catch {
      /* CDP endpoint not listening yet. */
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for WebView2 CDP at ${endpoint}`);
}

function terminateProcessTree(child: ChildProcessWithoutNullStreams): void {
  if (child.exitCode !== null || child.pid === undefined) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    child.kill('SIGTERM');
  }
}

export const test = base.extend<DesktopProcessFixtures>({
  desktopApp: async ({}, use) => {
    const binaryPath = resolveDesktopBinary();
    const port = await allocateFreePort();
    const cdpEndpoint = `http://127.0.0.1:${port}`;
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'kotobaboy-e2e-desktop-'));
    const appDataDir = path.join(tempRoot, 'AppData', 'Roaming');
    const localAppDataDir = path.join(tempRoot, 'AppData', 'Local');
    const cacheDir = path.join(tempRoot, 'Cache');
    const webviewUserDataDir = path.join(tempRoot, 'WebView2UserData');

    fs.mkdirSync(appDataDir, { recursive: true });
    fs.mkdirSync(localAppDataDir, { recursive: true });
    fs.mkdirSync(cacheDir, { recursive: true });
    fs.mkdirSync(webviewUserDataDir, { recursive: true });

    let stdout = '';
    let stderr = '';

    const child = spawn(binaryPath, [], {
      cwd: path.dirname(binaryPath),
      env: {
        ...process.env,
        APPDATA: appDataDir,
        LOCALAPPDATA: localAppDataDir,
        KOTOBABOY_APP_DATA_DIR: appDataDir,
        KOTOBABOY_APP_CACHE_DIR: cacheDir,
        WEBVIEW2_USER_DATA_FOLDER: webviewUserDataDir,
        WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port} --remote-allow-origins=*`,
      },
      stdio: 'pipe',
    });

    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });

    let browser: Browser | null = null;
    try {
      await waitForCdpReady(cdpEndpoint, child, 25_000);
      browser = await chromium.connectOverCDP(cdpEndpoint);

      let page: Page | undefined;
      const deadline = Date.now() + 15_000;
      while (Date.now() < deadline) {
        const pages = browser.contexts().flatMap((ctx) => ctx.pages());
        page = pages.find((p) => !p.url().startsWith('devtools://'));
        if (page) break;
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
      if (!page) {
        throw new Error('Connected to WebView2 CDP, but no application page was found.');
      }

      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await use({
        page,
        appDataDir,
        cdpEndpoint,
        logs: () => ({ stdout, stderr }),
      });

      expect(pageErrors, `Unexpected desktop pageerror: ${pageErrors.join('; ')}`).toEqual([]);
    } finally {
      if (browser) {
        await browser.close().catch(() => undefined);
      }
      terminateProcessTree(child);
      try {
        fs.rmSync(tempRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      } catch {
        /* WebView2 subprocess handles on Windows may linger briefly after taskkill. */
      }
    }
  },
});

export { expect };
