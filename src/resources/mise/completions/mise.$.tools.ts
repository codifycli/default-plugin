import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { byPopularity, RankedCompletions, sortByRanking } from '../../../utils/completions.js';

// mise has no download counts. These are the tools people reach for first; the rest of the registry follows.
const POPULAR = [
  'node', 'python', 'go', 'java', 'ruby', 'rust', 'bun', 'deno', 'pnpm', 'terraform', 'kubectl', 'helm', 'jq',
  'uv', 'yarn', 'gradle', 'maven', 'erlang', 'elixir', 'php', 'zig', 'dotnet', 'awscli', 'gcloud', 'opentofu',
  'ripgrep', 'fzf', 'gh', 'just', 'watchexec', 'shellcheck', 'golangci-lint', 'kotlin', 'scala', 'swift',
];

interface RegistryEntry {
  short: string;
}

// Installs mise into a temp dir with the official installer and reads its registry of short names.
async function loadRegistry(): Promise<string[]> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'codify-mise-'));
  const bin = path.join(dir, 'mise');

  try {
    execFileSync('sh', ['-c', 'curl -fsSL https://mise.run | sh'], {
      env: { ...process.env, MISE_INSTALL_PATH: bin, MISE_QUIET: '1' },
      stdio: ['ignore', 'ignore', 'pipe'], // stderr is included in the error if it fails
    });

    const output = execFileSync(bin, ['registry', '--json', '--hide-aliased'], {
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });

    return (JSON.parse(output) as RegistryEntry[]).map((e) => e.short).filter(Boolean);
  } finally {
    fs.rmSync(dir, { force: true, recursive: true });
  }
}

// Values are full tool@version specs so picking one gives a valid entry: node@lts first, then <tool>@latest
export default async function loadRanked(): Promise<RankedCompletions> {
  const names = sortByRanking(await loadRegistry(), POPULAR);
  return byPopularity(['node@lts', ...names.map((name) => `${name}@latest`)]);
}
