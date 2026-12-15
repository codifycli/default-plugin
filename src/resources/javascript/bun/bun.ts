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
  BUN_RC_LINE_REGEXES,
  CpuInfo,
  bunInstallDir,
  bunTarget,
  hasBunOnPath,
  installKind,
  rcLines,
  releaseUrl,
  versionFromTag,
} from './bun-utils.js';
import { BunGlobalPackagesParameter } from './global-packages-parameter.js';

export const schema = z.object({
  version: z.string()
    .describe('Bun version to install: a release (1.2.21), "latest" (upgraded when a new release is out) or "current" (keeps whatever is installed). Leave it out to install the newest release once and keep it.')
    .optional(),
  globalPackages: z.array(z.string())
    .describe('Packages to install globally with bun add -g, so their commands work anywhere, e.g. ["typescript", "@biomejs/biome", "vercel"]. Add an exact version to pin one: "typescript@5.7.2".')
    .optional(),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/javascript/bun/README.md' })
  .describe('Installs Bun, the fast JavaScript and TypeScript runtime, package manager, bundler and test runner, puts it on your PATH and installs global packages with bun add -g.');

export type BunConfig = z.infer<typeof schema>;

const defaultConfig: Partial<BunConfig> = {
  version: 'latest',
  globalPackages: [],
}

const exampleTools: ExampleConfig = {
  title: 'Bun with global command line tools',
  description: 'Install the newest Bun, keep it upgraded, and install TypeScript and Biome globally so tsc and biome work in every project.',
  configs: [{
    type: 'bun',
    version: 'latest',
    globalPackages: ['typescript', '@biomejs/biome'],
  }],
}

const exampleEditor: ExampleConfig = {
  title: 'Bun and VS Code with the Bun extension',
  description: 'Install Bun and VS Code with the official Bun extension, which runs and debugs Bun scripts and tests from the editor.',
  configs: [
    { type: 'bun' },
    { type: 'vscode' },
    { type: 'vscode-extensions', extensions: ['oven.bun-vscode'] },
  ],
}

export class BunResource extends Resource<BunConfig> {
  getSettings(): ResourceSettings<BunConfig> {
    return {
      id: 'bun',
      operatingSystems: [OS.Darwin, OS.Linux],
      requires: { linux: ['unzip'] },
      schema,
      parameterSettings: {
        version: {
          type: 'version',
          canModify: true,
          latest: () => latestRelease(),
          exists: (version) => releaseExists(version),
          releases: () => listReleases(),
        },
        globalPackages: { stateful: new BunGlobalPackagesParameter(), order: 1, primary: true, destroyItems: true },
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['javascript', 'typescript', 'node', 'nodejs', 'runtime', 'package-manager', 'bunx', 'bundler'],
        homepage: 'https://bun.sh',
        alternatives: ['nvm', 'fnm', 'pnpm'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleTools,
          example2: exampleEditor,
        },
      },
    }
  }

  override async refresh(parameters: Partial<BunConfig>): Promise<Partial<BunConfig> | null> {
    const $ = getPty();
    const { status, data } = await $.spawnSafe('bun --version');
    if (status !== SpawnStatus.SUCCESS) {
      return null;
    }

    // plugin-core reports it as "latest" or "current" when it fits the config
    return parameters.version === undefined ? {} : { version: data.trim() };
  }

  override async create(plan: CreatePlan<BunConfig>): Promise<void> {
    await this.installRelease(plan.desiredConfig.version);
    await this.addToPath();
  }

  override async modify(pc: ParameterChange<BunConfig>, _plan: ModifyPlan<BunConfig>): Promise<void> {
    if (pc.name !== 'version' || !pc.newValue) {
      return;
    }

    const binary = await this.findBinary();
    const kind = installKind(binary, bunInstallDir());
    if (kind !== 'bun-install') {
      throw new Error(`Bun is installed at ${binary} (${kind}), so Codify can't change its version. Upgrade it the way you installed it, or uninstall it and let Codify install Bun.`);
    }

    await this.installRelease(pc.newValue);
  }

  override async destroy(_plan: DestroyPlan<BunConfig>): Promise<void> {
    const installDir = bunInstallDir();
    const ownBinary = path.join(installDir, 'bin', 'bun');
    // Not on PATH when the startup file lines are gone: Codify's install is still in ~/.bun
    const binary = (await this.findBinary()) || (await FileUtils.fileExists(ownBinary) ? ownBinary : '');
    if (!binary) {
      return;
    }

    const kind = installKind(binary, installDir);
    if (kind !== 'bun-install') {
      Utils.log(`Leaving ${binary}: Bun was installed there by ${kind === 'other' ? 'something other than Codify' : kind}. Remove it the way you installed it.`);
      return;
    }

    // The global packages and Bun's package cache live in there too
    await fs.rm(installDir, { recursive: true, force: true });

    for (const file of Utils.getShellRcFiles()) {
      if (!(await FileUtils.fileExists(file))) {
        continue;
      }

      const contents = await fs.readFile(file, 'utf8');
      const kept = contents.split('\n').filter((line) => !BUN_RC_LINE_REGEXES.some((r) => r.test(line.trim())));
      if (kept.length !== contents.split('\n').length) {
        await fs.writeFile(file, kept.join('\n'));
        Utils.log(`Removed the Bun lines from ${file}`);
      }
    }
  }

  /** The release zip from GitHub into ~/.bun/bin, what Bun's install script does, without needing curl */
  private async installRelease(version?: string): Promise<void> {
    const $ = getPty();
    const target = bunTarget(process.platform, await cpuInfo());
    const binDir = path.join(bunInstallDir(), 'bin');
    const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-bun-'));

    try {
      const archive = path.join(temporaryDir, 'bun.zip');
      const concrete = version && /^\d+\.\d+\.\d+/.test(version) ? version : undefined;
      try {
        await downloadFile(releaseUrl(target, concrete), archive);
      } catch (error) {
        if (concrete && error instanceof Error && error.message.includes('HTTP 404')) {
          throw new Error(`There is no Bun release ${concrete}. The versions are listed on https://github.com/oven-sh/bun/releases.`);
        }

        throw error;
      }

      await $.spawn(`unzip -o -q ${shellArg(archive)} -d ${shellArg(temporaryDir)}`);
      await fs.mkdir(binDir, { recursive: true });

      const bun = path.join(binDir, 'bun');
      // Copy next to it and rename, so a running bun is never half overwritten
      await fs.copyFile(path.join(temporaryDir, `bun-${target}`, 'bun'), `${bun}.new`);
      await fs.chmod(`${bun}.new`, 0o755);
      await fs.rename(`${bun}.new`, bun);

      // bunx is bun under another name
      await fs.rm(path.join(binDir, 'bunx'), { force: true });
      await fs.symlink(bun, path.join(binDir, 'bunx'));
    } finally {
      await fs.rm(temporaryDir, { recursive: true, force: true });
    }
  }

  private async addToPath(): Promise<void> {
    for (const file of Utils.getShellRcFiles()) {
      if ((await FileUtils.fileExists(file)) && hasBunOnPath(await fs.readFile(file, 'utf8'))) {
        return;
      }
    }

    await FileUtils.addAllToStartupFile(rcLines(bunInstallDir()));
  }

  /** The real path of the bun on PATH (symlinks resolved), or '' */
  private async findBinary(): Promise<string> {
    const { status, data } = await getPty().spawnSafe('command -v bun', { interactive: true });
    const binary = status === SpawnStatus.SUCCESS ? data.trim().split('\n').at(-1)!.trim() : '';
    return binary ? fs.realpath(binary).catch(() => binary) : '';
  }
}

async function cpuInfo(): Promise<CpuInfo> {
  const $ = getPty();
  if (process.platform === 'darwin') {
    const rosetta = (await $.spawnSafe('sysctl -n sysctl.proc_translated')).data.trim() === '1';
    const features = (await $.spawnSafe('sysctl -n machdep.cpu.features machdep.cpu.leaf7_features')).data;
    return { arch: process.arch, avx2: /\bAVX2\b/i.test(features), rosetta };
  }

  const cpuinfo = await fs.readFile('/proc/cpuinfo', 'utf8').catch(() => '');
  return { arch: process.arch, avx2: /\bavx2\b/.test(cpuinfo), rosetta: false };
}

/** The newest release, from where github.com/oven-sh/bun/releases/latest redirects (no API rate limit) */
async function latestRelease(): Promise<string> {
  const response = await fetch('https://github.com/oven-sh/bun/releases/latest', { redirect: 'manual' });
  const version = versionFromTag(response.headers.get('location') ?? '');
  if (!version) {
    throw new Error(`Unable to find the newest Bun release (${response.status})`);
  }

  return version;
}

async function releaseExists(version: string): Promise<boolean> {
  const response = await fetch(`https://github.com/oven-sh/bun/releases/tag/bun-v${version}`, { method: 'HEAD' });
  return response.ok;
}

async function listReleases(): Promise<string[]> {
  const response = await fetch('https://api.github.com/repos/oven-sh/bun/releases?per_page=100', { headers: githubApiHeaders() });
  if (!response.ok) {
    throw new Error(`Unable to list the Bun releases (${response.status})`);
  }

  const releases = await response.json() as Array<{ draft: boolean; prerelease: boolean; tag_name: string }>;
  return releases
    .filter((r) => !r.draft && !r.prerelease)
    .map((r) => versionFromTag(r.tag_name))
    .filter((v): v is string => v !== null);
}
