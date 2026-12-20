import os from 'node:os';
import path from 'node:path';

/** Where LM Studio's installer (and the desktop app) put the `lms` command. */
export function lmsBinary(home = os.homedir()): string {
  return path.join(home, '.lmstudio', 'bin', 'lms');
}

/** The headless engine (llmster) the installer puts in ~/.lmstudio/llmster/<version>. */
export function llmsterDir(home = os.homedir()): string {
  return path.join(home, '.lmstudio', 'llmster');
}

/** "qwen/qwen3-8b@q4_k_m" and "Qwen/Qwen3-8B" are the same model as "qwen/qwen3-8b". */
export function normalizeModelKey(name: string): string {
  return name.trim().toLowerCase().split('@')[0];
}

/** The model keys in the output of `lms ls --json`. */
export function parseLmsList(output: string): string[] {
  const start = output.indexOf('[');
  if (start === -1) return [];
  const models = JSON.parse(output.slice(start)) as Array<{ modelKey?: string; type?: string }>;
  return models
    .filter((model) => model.type !== 'embedding' && typeof model.modelKey === 'string')
    .map((model) => model.modelKey as string);
}
