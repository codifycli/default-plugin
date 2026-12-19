import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { downloadFile } from '../../../utils/download.js';
import { FileUtils } from '../../../utils/file-utils.js';
import { githubApiHeaders } from '../../../utils/github-api-headers.js';
import { shellArg } from '../../../utils/shell-escape.js';
import {
  DENO_RC_LINE_REGEXES,
  denoInstallDir,
  denoTarget,
  hasDenoOnPath,
  installKind,
  parseDenoVersion,
  rcLines,
  releaseUrl,
  versionFromTag,
} from './deno-utils.js';

export const schema = z.object({
  version: z.string()
    .describe('Deno version to install: a release (2.5.6), "latest" (upgraded when a new release is out) or "current" (keeps whatever is installed). Leave it out to install the newest release once and keep it.')
    .optional(),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/javascript/deno/README.md' })
  .describe('Installs Deno, the secure JavaScript and TypeScript runtime with a built in formatter, linter, test runner and npm support, and puts it on your PATH.');

export type DenoConfig = z.infer<typeof schema>;

const defaultConfig: Partial<DenoConfig> = {
  version: 'latest',
}

const exampleLatest: ExampleConfig = {
  title: 'Deno, kept up to date',
  description: 'Install the newest Deno and upgrade it on every apply when a new release is out.',
  configs: [{
    type: 'deno',
    version: 'latest',
  }],
}

const exampleEditor: ExampleConfig = {
  title: 'Deno and VS Code with the Deno extension',
  description: 'Install Deno and VS Code with the official Deno extension, which gives the editor Deno\'s type checking, linting and formatting.',
  configs: [
    { type: 'deno', version: 'latest' },
    { type: 'vscode', extensions: ['denoland.vscode-deno'] },
  ],
}

export class DenoResource extends Resource<DenoConfig> {
  getSettings(): ResourceSettings<DenoConfig> {
    return {
      id: 'deno',
      operatingSystems: [OS.Darwin, OS.Linux],
      requires: { linux: ['unzip'] },
      schema,
      parameterSettings: {
        version: {
          type: 'version',
          canModify: true,
          primary: true,
          latest: () => latestRelease(),
          exists: (version) => releaseExists(version),
          releases: () => listReleases(),
        },
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['javascript', 'typescript', 'node', 'nodejs', 'runtime', 'jsr', 'deno-deploy', 'fresh'],
        homepage: 'https://deno.com',
        alternatives: ['bun', 'nvm'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleLatest,
          example2: exampleEditor,
        },
      },
    }
  }

  override async refresh(parameters: Partial<DenoConfig>): Promise<Partial<DenoConfig> | null> {
    const $ = getPty();
    const { status, data } = await $.spawnSafe('deno --version');
    if (status !== SpawnStatus.SUCCESS) {
      return null;
    }

    if (parameters.version === undefined) {
      return {};
    }

    // plugin-core reports it as "latest" or "current" when it fits the config
    const version = parseDenoVersion(data);
    return version ? { version } : {};
  }

  override async create(plan: CreatePlan<DenoConfig>): Promise<void> {
    await this.installRelease(plan.desiredConfig.version);
    await this.addToPath();
  }

  override async modify(pc: ParameterChange<DenoConfig>, _plan: ModifyPlan<DenoConfig>): Promise<void> {
    if (pc.name !== 'version' || !pc.newValue) {
      return;
    }

    const binary = await this.findBinary();
    const kind = installKind(binary, denoInstallDir());
    if (kind !== 'deno-install') {
      throw new Error(`Deno is installed at ${binary} (${kind}), so Codify can't change its version. Upgrade it the way you installed it, or uninstall it and let Codify install Deno.`);
    }

    await this.installRelease(pc.newValue);
  }

  override async destroy(_plan: DestroyPlan<DenoConfig>): Promise<void> {
    const installDir = denoInstallDir();
    const ownBinary = path.join(installDir, 'bin', 'deno');
    // Not on PATH when the startup file lines are gone: Codify's install is still in ~/.deno
    const binary = (await this.findBinary()) || (await FileUtils.fileExists(ownBinary) ? ownBinary : '');
    if (!binary) {
      return;
    }

    const kind = installKind(binary, installDir);
    if (kind !== 'deno-install') {
      Utils.log(`Leaving ${binary}: Deno was installed there by ${kind === 'other' ? 'something other than Codify' : kind}. Remove it the way you installed it.`);
      return;
    }

    // Commands installed with deno install -g live in ~/.deno/bin too
    await fs.rm(installDir, { recursive: true, force: true });
    Utils.log(`Removed ${installDir}. Deno's download cache (deno info shows where) is kept, delete it by hand to free the space.`);

    for (const file of Utils.getShellRcFiles()) {
      if (!(await FileUtils.fileExists(file))) {
        continue;
      }

      const contents = await fs.readFile(file, 'utf8');
      const kept = contents.split('\n').filter((line) => !DENO_RC_LINE_REGEXES.some((r) => r.test(line.trim())));
      if (kept.length !== contents.split('\n').length) {
        await fs.writeFile(file, kept.join('\n'));
        Utils.log(`Removed the Deno lines from ${file}`);
      }
    }
  }

  /** The release zip from GitHub into ~/.deno/bin, what Deno's install script does, without needing curl */
  private async installRelease(version?: string): Promise<void> {
    const $ = getPty();
    const rosetta = Utils.isMacOS() && (await $.spawnSafe('sysctl -n sysctl.proc_translated')).data.trim() === '1';
    const target = denoTarget(process.platform, process.arch, rosetta);
    const binDir = path.join(denoInstallDir(), 'bin');
    const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-deno-'));

    try {
      const archive = path.join(temporaryDir, 'deno.zip');
      const concrete = version && /^\d+\.\d+\.\d+/.test(version) ? version : undefined;
      try {
        await downloadFile(releaseUrl(target, concrete), archive);
      } catch (error) {
        if (concrete && error instanceof Error && error.message.includes('HTTP 404')) {
          throw new Error(`There is no Deno release ${concrete}. The versions are listed on https://github.com/denoland/deno/releases.`);
        }

        throw error;
      }

      await $.spawn(`unzip -o -q ${shellArg(archive)} -d ${shellArg(temporaryDir)}`);
      await fs.mkdir(binDir, { recursive: true });

      const deno = path.join(binDir, 'deno');
      // Copy next to it and rename, so a running deno is never half overwritten
      await fs.copyFile(path.join(temporaryDir, 'deno'), `${deno}.new`);
      await fs.chmod(`${deno}.new`, 0o755);
      await fs.rename(`${deno}.new`, deno);
    } finally {
      await fs.rm(temporaryDir, { recursive: true, force: true });
    }
  }

  private async addToPath(): Promise<void> {
    for (const file of Utils.getShellRcFiles()) {
      if ((await FileUtils.fileExists(file)) && hasDenoOnPath(await fs.readFile(file, 'utf8'))) {
        return;
      }
    }

    await FileUtils.addAllToStartupFile(rcLines(denoInstallDir()));
  }

  /** The real path of the deno on PATH (symlinks resolved), or '' */
  private async findBinary(): Promise<string> {
    const { status, data } = await getPty().spawnSafe('command -v deno', { interactive: true });
    const binary = status === SpawnStatus.SUCCESS ? data.trim().split('\n').at(-1)!.trim() : '';
    return binary.startsWith('/') ? fs.realpath(binary).catch(() => binary) : '';
  }
}

/** The newest release, from where github.com/denoland/deno/releases/latest redirects (no API rate limit) */
async function latestRelease(): Promise<string> {
  const response = await fetch('https://github.com/denoland/deno/releases/latest', { redirect: 'manual' });
  const version = versionFromTag(response.headers.get('location') ?? '');
  if (!version) {
    throw new Error(`Unable to find the newest Deno release (${response.status})`);
  }

  return version;
}

async function releaseExists(version: string): Promise<boolean> {
  const response = await fetch(`https://github.com/denoland/deno/releases/tag/v${version}`, { method: 'HEAD' });
  return response.ok;
}

async function listReleases(): Promise<string[]> {
  const response = await fetch('https://api.github.com/repos/denoland/deno/releases?per_page=100', { headers: githubApiHeaders() });
  if (!response.ok) {
    throw new Error(`Unable to list the Deno releases (${response.status})`);
  }

  const releases = await response.json() as Array<{ draft: boolean; prerelease: boolean; tag_name: string }>;
  return releases
    .filter((r) => !r.draft && !r.prerelease)
    .map((r) => versionFromTag(r.tag_name))
    .filter((v): v is string => v !== null);
}
