import * as cp from 'node:child_process';

import { WslDistro, decodeWslOutput, inDistroArgs, parseWslListVerbose } from './wsl-utils.js';

export interface WslResult {
  exitCode: number;
  output: string;
}

/**
 * Runs wsl.exe directly (no shell) and returns its decoded output. For lookups whose output is parsed, and for the one
 * command that takes a secret on stdin (chpasswd), so the password never appears on a command line, in the process
 * list or in the CLI's command preview. Commands that change things and should show in the progress view go through
 * the pty instead. Never throws: a failure to start is exit code -1.
 */
export async function wslExec(args: string[], options: { input?: string; timeoutMs?: number } = {}): Promise<WslResult> {
  return new Promise((resolve) => {
    const child = cp.spawn('wsl.exe', args, {
      // WSL 0.64+ writes its own messages as UTF-8 instead of UTF-16LE with this. Older ones ignore it (decoded anyway)
      env: { ...process.env, WSL_UTF8: '1' },
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });

    const chunks: Buffer[] = [];
    child.stdout.on('data', (data: Buffer) => chunks.push(data));
    child.stderr.on('data', (data: Buffer) => chunks.push(data));

    const timer = options.timeoutMs
      ? setTimeout(() => child.kill(), options.timeoutMs)
      : undefined;

    let settled = false;
    const finish = (exitCode: number, extra = '') => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve({ exitCode, output: decodeWslOutput(Buffer.concat(chunks)) + extra });
    };

    child.on('error', (error) => finish(-1, error.message));
    child.on('close', (code) => finish(code ?? -1));

    child.stdin.on('error', () => {});
    child.stdin.end(options.input ?? '');
  });
}

/** Whether WSL itself is installed and working (`wsl --status` fails on the inbox stub and before the restart) */
export async function isWslInstalled(): Promise<boolean> {
  const { exitCode } = await wslExec(['--status'], { timeoutMs: 60_000 });
  return exitCode === 0;
}

/** The registered distros. Empty when there are none (`wsl --list` then fails with "no installed distributions") */
export async function listDistros(): Promise<WslDistro[]> {
  const { exitCode, output } = await wslExec(['--list', '--verbose'], { timeoutMs: 60_000 });
  return exitCode === 0 ? parseWslListVerbose(output) : [];
}

/** Runs a program in the distro as the given user (else the distro's default user) and returns its output */
export async function runInDistro(distro: string, program: string[], options: { input?: string; user?: string } = {}): Promise<WslResult> {
  return wslExec(['-d', distro, ...(options.user ? ['-u', options.user] : []), '-e', ...inDistroArgs(program)], {
    input: options.input,
    timeoutMs: 5 * 60_000,
  });
}
