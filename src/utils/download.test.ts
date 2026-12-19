import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const spawn = vi.fn();
const spawnSafe = vi.fn();
const installViaPkgMgr = vi.fn();
let isMacOS = false;

vi.mock('@codifycli/plugin-core', async (importOriginal) => {
  const original = await importOriginal<typeof import('@codifycli/plugin-core')>();
  return {
    ...original,
    getPty: () => ({ spawn, spawnSafe }),
    Utils: { ...original.Utils, isMacOS: () => isMacOS, installViaPkgMgr, log: vi.fn() },
  };
});

const { downloadFile, runInstallScript } = await import('./download.js');

function response(status: number, body = ''): Response {
  return new Response(status === 200 ? body : null, { status });
}

describe('downloadFile', () => {
  let dir: string;
  const fetchMock = vi.fn();

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'download-test-'));
    vi.stubGlobal('fetch', fetchMock);
    vi.useFakeTimers({ toFake: ['setTimeout'] });
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
    vi.unstubAllGlobals();
    vi.useRealTimers();
    fetchMock.mockReset();
    spawn.mockReset();
  });

  it('writes the file and leaves no .part behind', async () => {
    fetchMock.mockResolvedValueOnce(response(200, 'hello'));
    const file = path.join(dir, 'nested', 'a.txt');
    await downloadFile('https://example.com/a', file);

    expect(fs.readFileSync(file, 'utf8')).toBe('hello');
    expect(fs.existsSync(`${file}.part`)).toBe(false);
  });

  it('retries server errors and network errors', async () => {
    fetchMock
      .mockResolvedValueOnce(response(503))
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(response(200, 'ok'));
    const file = path.join(dir, 'b.txt');
    let settled = false;
    const done = downloadFile('https://example.com/b', file).finally(() => {
      settled = true;
    });
    // the retry waits only start after the async file work of the failed attempt
    while (!settled) {
      await vi.advanceTimersByTimeAsync(1000);
    }

    await done;

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fs.readFileSync(file, 'utf8')).toBe('ok');
  });

  it('fails right away on a 404 and writes nothing', async () => {
    fetchMock.mockResolvedValueOnce(response(404));
    const file = path.join(dir, 'c.txt');

    await expect(downloadFile('https://example.com/c', file)).rejects.toThrow('Unable to download https://example.com/c: HTTP 404');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fs.readdirSync(dir)).toEqual([]);
  });

  it('installs into a root owned destination with install(1)', async () => {
    fetchMock.mockResolvedValueOnce(response(200, 'key'));
    await downloadFile('https://example.com/key.asc', '/etc/apt/keyrings/x.asc', { requiresRoot: true });

    expect(spawn).toHaveBeenCalledWith(expect.stringMatching(/^install -D -m 644 .*x\.asc' '\/etc\/apt\/keyrings\/x\.asc'$/), { requiresRoot: true });
  });
});

describe('runInstallScript', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(200, 'echo hi')));
    spawn.mockResolvedValue({ status: 'success', data: '' });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    spawn.mockReset();
    spawnSafe.mockReset();
    installViaPkgMgr.mockReset();
  });

  it('installs curl first on Linux when it is missing, then runs the downloaded script', async () => {
    isMacOS = false;
    spawnSafe.mockResolvedValueOnce({ status: 'error', data: '' });
    await runInstallScript('https://example.com/install.sh', { shell: 'bash', args: ['-y'], env: { A: '1' }, interactive: true });

    expect(installViaPkgMgr).toHaveBeenCalledWith('curl');
    expect(spawn).toHaveBeenCalledWith(expect.stringMatching(/^bash '.*install\.sh' '-y'$/), { env: { A: '1' }, interactive: true });
  });
});

describe('resources', () => {
  // These run only on macOS, which always has /usr/bin/curl, or only on the GitHub runner that builds completions
  const ALLOWED = [
    'apple-notarization/developer-id-certificate/developer-id-certificate.ts',
    'homebrew/homebrew.ts', // the uninstall script of /opt/homebrew (macOS)
    'mise/mise-registry.ts',
    'utm/utm-vm/utm-vm.ts',
  ];

  it('download with downloadFile or runInstallScript instead of running curl or wget', () => {
    const root = path.join(import.meta.dirname, '..', 'resources');
    const offenders: string[] = [];
    for (const file of fs.readdirSync(root, { recursive: true }) as string[]) {
      if (!file.endsWith('.ts') || file.endsWith('.test.ts') || file.includes(`${path.sep}completions${path.sep}`)
        || ALLOWED.includes(file.split(path.sep).join('/'))) {
        continue;
      }

      const lines = fs.readFileSync(path.join(root, file), 'utf8').split('\n')
        .filter((line) => !/^\s*(\/\/|\*)/.test(line));
      // curl or wget at the start of a command: after a quote, a pipe, `$(` or `;`, and followed by an option or a URL
      if (lines.some((line) => /(?:^|[`'"(|;&]|\$\()\s*(?:\/usr\/bin\/)?(?:curl|wget)\s+(?:-|'|"|\$|https?:)/.test(line))) {
        offenders.push(file);
      }
    }

    expect(offenders).toEqual([]);
  });
});
