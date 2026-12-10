import { getPty, SpawnStatus, Utils } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { modelNamesFromManifestPaths } from './huggingface-models.js';
import { shellArg } from '../../utils/shell-escape.js';

/**
 * Parses the output of `ollama list` into model names (with tag).
 *   NAME              ID            SIZE    MODIFIED
 *   llama3.2:latest   abc123...     2.0 GB  2 hours ago
 */
export function parseOllamaList(output: string): string[] {
  return output
    .split('\n')
    .filter(Boolean)
    .slice(1)
    .map((line) => line.split(/\s+/)[0])
    .filter(Boolean);
}

/**
 * The installed models. Asks the server, and reads Ollama's model folders when the server isn't running (after a
 * reboot or on WSL without systemd), so stopped servers don't look like missing models.
 */
export async function listInstalledModels(): Promise<string[] | null> {
  const $ = getPty();

  const { status, data } = await $.spawnSafe('ollama list');
  if (status === SpawnStatus.SUCCESS) {
    return parseOllamaList(data);
  }

  const { status: whichStatus } = await $.spawnSafe('which ollama');
  if (whichStatus !== SpawnStatus.SUCCESS) {
    return null;
  }

  const names = new Set<string>();
  for (const folder of modelFolders()) {
    for (const name of modelNamesFromManifestPaths(await listFiles(path.join(folder, 'manifests')))) {
      names.add(name);
    }
  }

  return [...names];
}

/** Where Ollama keeps models: OLLAMA_MODELS, the user's ~/.ollama, and the Linux service's home. */
function modelFolders(): string[] {
  return [
    process.env.OLLAMA_MODELS,
    path.join(os.homedir(), '.ollama', 'models'),
    '/usr/share/ollama/.ollama/models',
  ].filter((folder): folder is string => Boolean(folder));
}

async function listFiles(root: string): Promise<string[]> {
  try {
    const entries = await fs.readdir(root, { recursive: true, withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile())
      .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)));
  } catch {
    return [];
  }
}

/**
 * Starts the Ollama server when it isn't running: with brew services on macOS, systemd on Linux, and `ollama serve` in
 * the background on Linux without systemd (WSL distros where systemd is off).
 */
export async function ensureOllamaServerRunning(): Promise<void> {
  const $ = getPty();

  if ((await $.spawnSafe('ollama list', { interactive: true })).status === SpawnStatus.SUCCESS) {
    return;
  }

  if (Utils.isMacOS()) {
    await $.spawn('brew services start ollama', { interactive: true });
  } else if (await hasSystemd()) {
    await $.spawn('systemctl start ollama', { interactive: true, requiresRoot: true });
  } else {
    Utils.log('systemd is not running, so Ollama is started with `ollama serve` in the background. It stops when the machine (or WSL) restarts.');
    const logFile = path.join(os.homedir(), '.ollama', 'serve.log');
    await fs.mkdir(path.dirname(logFile), { recursive: true });
    await $.spawn(`setsid nohup ollama serve > ${shellArg(logFile)} 2>&1 < /dev/null &`, { interactive: true });
  }

  for (let attempt = 0; attempt < 30; attempt++) {
    // eslint-disable-next-line no-await-in-loop
    if ((await $.spawnSafe('ollama list', { interactive: true })).status === SpawnStatus.SUCCESS) {
      return;
    }

    // eslint-disable-next-line no-await-in-loop
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  throw new Error('The Ollama server did not start. Start it with `ollama serve` and apply again.');
}

/** systemd runs as PID 1 when /run/systemd/system exists (the check systemd's own sd_booted() does). */
export async function hasSystemd(): Promise<boolean> {
  try {
    await fs.access('/run/systemd/system');
    return true;
  } catch {
    return false;
  }
}
