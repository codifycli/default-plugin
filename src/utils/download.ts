import { getPty, SpawnOptions, SpawnResult } from '@codifycli/plugin-core';
import { createWriteStream } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream } from 'node:stream/web';

import { ensureCurl } from './ensure-curl.js';
import { shellArg } from './shell-escape.js';

export interface DownloadOptions {
  headers?: Record<string, string>;
  /** Attempts before giving up, for network errors and 5xx/429 answers. Default 5. */
  attempts?: number;
  /** The destination needs root (ex: /etc/apt/keyrings): download as the user, then install it there with mode 644. */
  requiresRoot?: boolean;
}

/**
 * Downloads a file with Node's own fetch, so it works on a system without curl or wget (minimal Linux images ship
 * neither). Follows redirects, retries network errors and server errors, and writes to `<destination>.part` first so
 * a failed download never leaves a half written file at `destination`.
 */
export async function downloadFile(url: string, destination: string, options: DownloadOptions = {}): Promise<void> {
  if (options.requiresRoot) {
    const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-download-'));
    try {
      const file = path.join(temporaryDir, path.basename(destination));
      await downloadFile(url, file, { ...options, requiresRoot: false });
      await getPty().spawn(`install -D -m 644 ${shellArg(file)} ${shellArg(destination)}`, { requiresRoot: true });
    } finally {
      await fs.rm(temporaryDir, { recursive: true, force: true });
    }

    return;
  }

  const attempts = options.attempts ?? 5;
  const partial = `${destination}.part`;
  await fs.mkdir(path.dirname(destination), { recursive: true });

  for (let attempt = 1; ; attempt++) {
    try {
      await downloadOnce(url, partial, options.headers);
      await fs.rename(partial, destination);
      return;
    } catch (error) {
      await fs.rm(partial, { force: true });
      if (attempt >= attempts || !isRetryable(error)) {
        throw new Error(`Unable to download ${url}: ${error instanceof Error ? error.message : String(error)}`);
      }

      await new Promise((resolve) => setTimeout(resolve, 3000 * attempt));
    }
  }
}

class HttpError extends Error {
  constructor(readonly status: number, statusText: string) {
    super(`HTTP ${status} ${statusText}`.trim());
  }
}

function isRetryable(error: unknown): boolean {
  if (error instanceof HttpError) {
    return error.status >= 500 || error.status === 429;
  }

  return true; // network errors (reset connections, DNS, timeouts)
}

async function downloadOnce(url: string, file: string, headers?: Record<string, string>): Promise<void> {
  const response = await fetch(url, { headers, redirect: 'follow' });
  if (!response.ok || !response.body) {
    throw new HttpError(response.status, response.statusText);
  }

  const total = Number(response.headers.get('content-length')) || 0;
  const name = path.basename(file, '.part');
  let received = 0;
  let lastReported = 0;

  const body = Readable.fromWeb(response.body as ReadableStream<Uint8Array>);
  // Progress for big downloads in the command output the CLI previews, every 10%
  if (total > 10 * 1024 * 1024) {
    body.on('data', (chunk: Buffer) => {
      received += chunk.length;
      const percent = Math.floor((received / total) * 10) * 10;
      if (percent > lastReported) {
        lastReported = percent;
        process.stdout.write(`Downloading ${name}: ${percent}%\n`);
      }
    });
  }

  await pipeline(body, createWriteStream(file));
}

export interface InstallScriptOptions extends Omit<SpawnOptions, 'cwd'> {
  /** The shell that runs the script. Default sh. */
  shell?: 'bash' | 'sh' | '/bin/bash';
  /** Arguments passed to the script (what `| sh -s -- <args>` would pass). */
  args?: string[];
}

/**
 * Runs an install script from a URL, the `curl -fsSL <url> | sh` of a tool's install instructions. The script is
 * downloaded with Node (so a missing curl can't break the download), but curl is installed first anyway: nearly every
 * one of these scripts downloads the tool itself with curl (or wget when it has no curl).
 */
export async function runInstallScript(url: string, options: InstallScriptOptions = {}): Promise<SpawnResult> {
  const { shell = 'sh', args = [], ...spawnOptions } = options;
  await ensureCurl();

  const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-install-'));
  try {
    const script = path.join(temporaryDir, 'install.sh');
    await downloadFile(url, script);
    return await getPty().spawn([shell, shellArg(script), ...args.map((a) => shellArg(a))].join(' '), spawnOptions);
  } finally {
    await fs.rm(temporaryDir, { recursive: true, force: true });
  }
}
