import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const spawnSafe = vi.fn();
const pressKey = vi.fn();

vi.mock('@codifycli/plugin-core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@codifycli/plugin-core')>()),
  CodifyCliSender: { requestPressKeyToContinuePrompt: (...args: unknown[]) => pressKey(...args) },
  getPty: () => ({ spawnSafe }),
}));

const {
  buildProbeArgs,
  classifyProbeError,
  ensureAutomationPermission,
  forgetAutomationPermission,
  dialogPrompt,
  terminalName,
} = await import('./automation-permission.js');

// eslint-disable-next-line no-control-regex
const strip = (text: unknown) => String(text).replaceAll(/\u001B\[\d+m/g, '');

const target = { appName: 'UTM', bundleId: 'com.utmapp.UTM', probe: 'count virtual machines' };
const DENIED = 'execution error: Not authorized to send Apple events to UTM. (-1743)';

/** Answers `open` right away and the test command with `result` after `delayMs`. */
function probeAnswers(...results: Array<{ data: string; delayMs?: number; status: 'error' | 'success' }>) {
  spawnSafe.mockImplementation(async (command: string) => {
    if (!command.startsWith('osascript')) {
      return { data: '', status: 'success' };
    }

    const result = results.shift() ?? { data: '', status: 'success' };
    await new Promise((resolve) => { setTimeout(resolve, result.delayMs ?? 0); });
    return { data: result.data, status: result.status };
  });
}

const probes = () => spawnSafe.mock.calls.filter(([c]) => String(c).startsWith('osascript')).length;

describe('automation permission', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    forgetAutomationPermission(target);
    pressKey.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('shows nothing when the app answers right away, and only checks once', async () => {
    probeAnswers({ data: '0', status: 'success' });
    expect(await ensureAutomationPermission(target, { onDenied: 'throw' })).toBe('allowed');
    expect(await ensureAutomationPermission(target, { onDenied: 'throw' })).toBe('allowed');
    expect(pressKey).not.toHaveBeenCalled();
    expect(probes()).toBe(1);
    expect(spawnSafe.mock.calls[0][0]).toBe("open -g -b 'com.utmapp.UTM'");
  });

  it('shows the waiting panel while the dialog is open', async () => {
    probeAnswers({ data: '2', delayMs: 2500, status: 'success' });
    expect(await ensureAutomationPermission(target, { onDenied: 'throw' })).toBe('allowed');
    expect(pressKey).toHaveBeenCalledTimes(1);
    expect(strip(pressKey.mock.calls[0][0])).toMatch(/^Allow .+ to control UTM\n/);
    expect(strip(pressKey.mock.calls[0][0])).toContain('wants access to control "UTM"');
  });

  it('asks again when a key was pressed before the dialog was answered', async () => {
    probeAnswers({ data: '2', delayMs: 3500, status: 'success' });
    expect(await ensureAutomationPermission(target, { onDenied: 'throw' })).toBe('allowed');
    expect(pressKey.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(strip(pressKey.mock.calls[1][0])).toMatch(/^macOS is still waiting for your answer/);
  }, 10_000);

  it('checks once for resources refreshed at the same time', async () => {
    probeAnswers({ data: '0', delayMs: 100, status: 'success' });
    await Promise.all([
      ensureAutomationPermission(target, { onDenied: 'ask' }),
      ensureAutomationPermission(target, { onDenied: 'ask' }),
    ]);
    expect(probes()).toBe(1);
  });

  it('opens the settings and fails with onDenied throw', async () => {
    probeAnswers({ data: DENIED, status: 'error' });
    await expect(ensureAutomationPermission(target, { onDenied: 'throw' })).rejects.toThrow(/Privacy & Security > Automation/);
    expect(spawnSafe).toHaveBeenCalledWith(expect.stringContaining('Privacy_Automation'));
    expect(pressKey).not.toHaveBeenCalled();
  });

  it('waits for the user to turn it on in System Settings, then checks again', async () => {
    probeAnswers({ data: DENIED, status: 'error' }, { data: '0', status: 'success' });
    expect(await ensureAutomationPermission(target, { onDenied: 'ask' })).toBe('allowed');
    expect(pressKey).toHaveBeenCalledTimes(1);
    expect(strip(pressKey.mock.calls[0][0])).toMatch(/^Turn on UTM for .+ in System Settings/);
    expect(strip(pressKey.mock.calls[0][0])).toContain('Privacy & Security > Automation');
    expect(probes()).toBe(2);
  });

  it('lets the resource carry on without it', async () => {
    probeAnswers({ data: DENIED, status: 'error' });
    expect(await ensureAutomationPermission(target, { onDenied: 'return' })).toBe('denied');
    expect(pressKey).not.toHaveBeenCalled();
  });
});

describe('automation permission helpers', () => {
  it('reads what was clicked from the test command', () => {
    expect(classifyProbeError(DENIED)).toBe('denied');
    expect(classifyProbeError('execution error: UTM got an error: AppleEvent timed out. (-1712)')).toBe('no-answer');
    // An error from the app itself means the event got through
    expect(classifyProbeError('execution error: UTM got an error: Can’t get virtual machine 1. (-1728)')).toBe('allowed');
  });

  it('builds the test command with a long timeout', () => {
    expect(buildProbeArgs(target)).toBe("-e 'with timeout of 600 seconds' -e 'tell application id \"com.utmapp.UTM\" to count virtual machines' -e 'end timeout'");
  });

  it('names the terminal macOS asks about', () => {
    expect(terminalName('Apple_Terminal')).toBe('Terminal');
    expect(terminalName('iTerm.app')).toBe('iTerm');
    expect(terminalName('something-else')).toBe('your terminal');
    expect(terminalName(undefined)).toBe('your terminal');
  });

  it('tells the user the dialog is outside the terminal', () => {
    expect(strip(dialogPrompt(target))).toMatch(/dialog outside this terminal/);
  });
});

describe('resources that run AppleScript', () => {
  it('check the permission first (ensureAutomationPermission)', () => {
    const root = path.resolve(import.meta.dirname, '../resources');
    const offenders: string[] = [];
    const visit = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          visit(full);
        } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts')) {
          const source = fs.readFileSync(full, 'utf8');
          // The folder (a resource and its helpers) must use the helper when any of its files runs osascript
          if (/osascript/.test(source) && !folderUsesHelper(dir)) {
            offenders.push(path.relative(root, full));
          }
        }
      }
    };

    const folderUsesHelper = (dir: string) => fs.readdirSync(dir)
      .filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'))
      .some((name) => fs.readFileSync(path.join(dir, name), 'utf8').includes('ensureAutomationPermission'));

    visit(root);
    expect(offenders, 'These run osascript without ensureAutomationPermission() from src/utils/automation-permission.ts').toEqual([]);
  });
});
