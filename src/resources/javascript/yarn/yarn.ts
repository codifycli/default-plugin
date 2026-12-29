import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  ParameterChange,
  RefreshContext,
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

import { shellArg } from '../../../utils/shell-escape.js';
import {
  BERRY_REGISTRY_URL,
  CLASSIC_REGISTRY_URL,
  COREPACK_ENV,
  corepackSpec,
  installKind,
  mergeReleases,
  parseYarnVersion,
} from './yarn-utils.js';

export const schema = z.object({
  version: z.string()
    .optional()
    .describe('The Yarn version to use outside of projects: a release (4.12.0, or 4 for the newest 4.x), 1.22.22 for Yarn Classic, a range like ">=4", "latest" (upgraded when a new release is out) or "current" (keeps the installed version). Projects that set "packageManager" in package.json still get their own version. Defaults to the newest stable release.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/javascript/yarn/README.md' })
  .describe('Installs Yarn, the JavaScript package manager, through Corepack (the way Yarn recommends), and sets the global Yarn version. Each project still runs the Yarn version its package.json asks for.');

export type YarnConfig = z.infer<typeof schema>;

const defaultConfig: Partial<YarnConfig> = {
  version: 'latest',
};

const exampleLatest: ExampleConfig = {
  title: 'Node.js and the newest Yarn',
  description: 'Install the Node.js LTS with nvm, then Yarn through Corepack, kept on the newest release.',
  configs: [
    { type: 'nvm', global: 'lts', nodeVersions: ['lts'] },
    { type: 'yarn', version: 'latest' },
  ],
};

const exampleClassic: ExampleConfig = {
  title: 'Yarn Classic for older projects',
  description: 'Use Yarn 1 as the global yarn, for older projects that have a yarn.lock but no packageManager field in package.json.',
  configs: [{
    type: 'yarn',
    version: '1.22.22',
  }],
};

export class YarnResource extends Resource<YarnConfig> {
  getSettings(): ResourceSettings<YarnConfig> {
    return {
      id: 'yarn',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      // Corepack comes with Node.js, so Node.js goes first
      dependencies: ['nvm', 'fnm', 'mise-tool', 'asdf-install', 'homebrew'],
      parameterSettings: {
        version: {
          type: 'version',
          canModify: true,
          primary: true,
          latest: async () => (await registryInfo(BERRY_REGISTRY_URL)).latest,
          releases: async () => mergeReleases(
            (await registryInfo(CLASSIC_REGISTRY_URL)).versions,
            (await registryInfo(BERRY_REGISTRY_URL)).versions,
          ),
        },
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['node', 'nodejs', 'javascript', 'package-manager', 'corepack', 'yarn-berry', 'yarn-classic'],
        homepage: 'https://yarnpkg.com',
        alternatives: ['pnpm', 'npm', 'bun'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleLatest,
          example2: exampleClassic,
        },
      },
    };
  }

  override async refresh(parameters: Partial<YarnConfig>, context: RefreshContext<YarnConfig>): Promise<Partial<YarnConfig> | null> {
    const $ = getPty();
    if ((await $.spawnSafe('command -v yarn')).status !== SpawnStatus.SUCCESS) {
      return null;
    }

    if (!parameters.version && context.commandType !== 'import') {
      return {};
    }

    // Outside of any project, so a package.json's packageManager field doesn't decide the version
    const { status, data } = await $.spawnSafe('yarn --version', { cwd: os.tmpdir(), env: COREPACK_ENV });
    const version = status === SpawnStatus.SUCCESS ? parseYarnVersion(data) : undefined;
    // plugin-core reports it as "latest", ">=4" and so on when it fits the config
    return version ? { version } : {};
  }

  override async create(plan: CreatePlan<YarnConfig>): Promise<void> {
    const corepack = await ensureCorepack();
    await runCorepack(corepack, 'enable yarn');
    await setGlobalVersion(plan.desiredConfig.version);
  }

  override async modify(pc: ParameterChange<YarnConfig>, plan: ModifyPlan<YarnConfig>): Promise<void> {
    if (pc.name !== 'version') {
      return;
    }

    const yarnPath = await realYarnPath();
    if (yarnPath && installKind(yarnPath) !== 'corepack') {
      throw new Error(`yarn at ${yarnPath} wasn't installed with Corepack, so Codify can't switch its version. Remove it (or run "corepack enable yarn" to put Corepack's yarn first) and run Codify again.`);
    }

    await setGlobalVersion(plan.desiredConfig.version);
  }

  override async destroy(_plan: DestroyPlan<YarnConfig>): Promise<void> {
    const yarnPath = await realYarnPath();
    switch (installKind(yarnPath ?? '')) {
      case 'corepack': {
        const corepack = await findCorepack();
        if (corepack) {
          await runCorepack(corepack, 'disable yarn');
        }

        Utils.log('Kept the Yarn downloads in Corepack\'s cache (~/.cache/node/corepack). Delete the folder to free the space.');
        break;
      }

      case 'npm': {
        await getPty().spawn('npm uninstall -g yarn', { interactive: true });
        break;
      }

      case 'homebrew': {
        await Utils.uninstallViaPkgMgr('yarn');
        break;
      }

      default: {
        throw new Error(`yarn is installed at an unrecognized location: ${yarnPath}. Please uninstall it manually and re-run Codify.`);
      }
    }
  }
}

async function registryInfo(url: string): Promise<{ latest: string; versions: string[] }> {
  // The abbreviated metadata: dist-tags and the versions, without every release's package.json
  const response = await fetch(url, { headers: { Accept: 'application/vnd.npm.install-v1+json' } });
  if (!response.ok) {
    throw new Error(`Unable to fetch the Yarn releases (${response.status})`);
  }

  const info = await response.json() as { 'dist-tags': Record<string, string>; versions: Record<string, unknown> };
  return { latest: info['dist-tags'].latest, versions: Object.keys(info.versions) };
}

/** The last absolute path a `command -v` printed (the shell RC can print lines of its own first). */
async function commandPath(name: string): Promise<string | undefined> {
  const { status, data } = await getPty().spawnSafe(`command -v ${name}`, { interactive: true });
  if (status !== SpawnStatus.SUCCESS) {
    return undefined;
  }

  return data.trim().split('\n').map((line) => line.trim()).findLast((line) => line.startsWith('/'));
}

async function realYarnPath(): Promise<string | undefined> {
  const yarn = await commandPath('yarn');
  return yarn ? fs.realpath(yarn).catch(() => yarn) : undefined;
}

async function findCorepack(): Promise<string | undefined> {
  return commandPath('corepack');
}

/** Corepack comes with Node.js up to 24. Node.js 25 and newer leave it out, so it's installed with npm. */
async function ensureCorepack(): Promise<string> {
  const existing = await findCorepack();
  if (existing) {
    return existing;
  }

  if (!(await commandPath('npm'))) {
    throw new Error('Yarn is installed with Corepack, which comes with Node.js. Install Node.js first, for example with an "nvm" resource.');
  }

  Utils.log('Installing Corepack with npm (npm install -g corepack): this Node.js doesn\'t include it.');
  await getPty().spawn('npm install -g corepack', { interactive: true });

  const installed = await findCorepack();
  if (!installed) {
    throw new Error('npm installed Corepack, but corepack isn\'t on PATH. Open a new terminal and run Codify again.');
  }

  return installed;
}

/**
 * Corepack writes its yarn shim next to node. That folder is the user's with nvm, fnm and Homebrew, and root's when
 * Node.js comes from apt or dnf: then the command runs again as root.
 */
async function runCorepack(corepack: string, args: string): Promise<void> {
  const $ = getPty();
  const command = `${shellArg(corepack)} ${args}`;
  const { status } = await $.spawnSafe(command, { interactive: true, env: COREPACK_ENV });
  if (status !== SpawnStatus.SUCCESS) {
    await $.spawn(command, { requiresRoot: true, env: COREPACK_ENV });
  }
}

/** corepack install -g makes this the Yarn used outside of projects that pin their own. */
async function setGlobalVersion(version: string | undefined): Promise<void> {
  const corepack = await ensureCorepack();
  await getPty().spawn(`${shellArg(corepack)} install -g ${shellArg(corepackSpec(version))}`, {
    interactive: true,
    cwd: os.tmpdir(),
    env: COREPACK_ENV,
  });
}
