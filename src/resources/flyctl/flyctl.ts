import {
  ApplyNotes,
  CodifyCliSender,
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  FileUtils,
  PackageManager,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import path from 'node:path';

import { runInstallScript } from '../../utils/download.js';
import { INSTALL_SCRIPT_URL, flyctlBinDir, flyctlHome } from './flyctl-utils.js';

export const schema = z.object({})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/flyctl/README.md' })
  .describe('Installs flyctl (the fly command), the command line tool of Fly.io, which deploys apps and Docker images to servers close to your users, and runs Postgres, volumes and secrets for them.');

export type FlyctlConfig = z.infer<typeof schema>;

const exampleNode: ExampleConfig = {
  title: 'Deploy a Node.js app to Fly.io',
  description: 'Install Node.js and flyctl, then run fly launch in your project: it detects the framework, writes a Dockerfile and fly.toml and deploys it.',
  configs: [
    { type: 'node', version: 'lts' },
    { type: 'flyctl' },
  ],
};

const exampleWithDocker: ExampleConfig = {
  title: 'flyctl with Docker for local builds',
  description: 'Install Docker and flyctl, so you can test your image with docker run before fly deploy --local-only builds and pushes it from your own computer.',
  configs: [
    { type: 'docker' },
    { type: 'flyctl' },
  ],
};

export class FlyctlResource extends Resource<FlyctlConfig> {
  getSettings(): ResourceSettings<FlyctlConfig> {
    return {
      id: 'flyctl',
      operatingSystems: [OS.Darwin, OS.Linux],
      requires: { macOS: ['homebrew'], linux: ['curl'] },
      schema,
      registry: {
        category: ResourceCategory.CLOUD_INFRASTRUCTURE,
        keywords: ['fly', 'flyio', 'deploy', 'hosting', 'paas', 'docker', 'machines', 'heroku-alternative'],
        homepage: 'https://fly.io/docs/flyctl/',
        alternatives: ['vercel', 'netlify'],
        defaultConfig: {},
        exampleConfigs: {
          example1: exampleNode,
          example2: exampleWithDocker,
        },
      },
    };
  }

  override async refresh(): Promise<Partial<FlyctlConfig> | null> {
    const { status } = await getPty().spawnSafe('command -v flyctl');
    if (status === SpawnStatus.SUCCESS) return {};

    // Installed by the script, but the shell hasn't picked up ~/.fly/bin yet
    return await FileUtils.fileExists(path.join(flyctlBinDir(), 'flyctl')) ? {} : null;
  }

  override async create(_plan: CreatePlan<FlyctlConfig>): Promise<void> {
    if (Utils.isMacOS()) {
      await Utils.installViaPkgMgr('flyctl', undefined, PackageManager.BREW);
      return;
    }

    // Fly.io publishes no apt or dnf repository. Its script unpacks flyctl into ~/.fly/bin (with a fly link to it).
    // --non-interactive keeps it from asking to edit the shell startup file: Codify adds the PATH line itself, so it
    // can take it out again
    const binDir = flyctlBinDir();
    await runInstallScript(INSTALL_SCRIPT_URL, { args: ['--non-interactive'] });
    Utils.log(`Adding ${binDir} to PATH in your shell startup file.`);
    await FileUtils.addPathToShellRc(binDir, false);
    process.env.PATH = `${binDir}:${process.env.PATH ?? ''}`;
    CodifyCliSender.sendApplyNote(ApplyNotes.NEW_SHELL_REQUIRED, 'flyctl');
  }

  override async destroy(_plan: DestroyPlan<FlyctlConfig>): Promise<void> {
    const binDir = flyctlBinDir();
    if (Utils.isMacOS()) {
      await Utils.uninstallViaPkgMgr('flyctl', undefined, PackageManager.BREW);
    }

    if (await FileUtils.dirExists(binDir)) {
      await fs.rm(binDir, { recursive: true, force: true });
      Utils.log(`Removing ${binDir} from PATH in your shell startup file.`);
      await FileUtils.removePathFromShellRc(binDir);
    }

    Utils.log(`Kept ${flyctlHome()}: it holds your Fly.io login (config.yml). Your apps keep running on Fly.io: remove one with fly apps destroy <name> before uninstalling if you don't want to pay for it.`);
  }
}
