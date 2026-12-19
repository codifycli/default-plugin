import { CreatePlan, DestroyPlan, ExampleConfig, ModifyPlan, ParameterChange, RefreshContext, Resource, ResourceSettings, getPty, Utils, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory, ResourceConfig } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { FileUtils } from '../../../utils/file-utils.js';
import { PnpmGlobalEnvStatefulParameter } from './pnpm-global-env-stateful-parameter.js';
import { runInstallScript } from '../../../utils/download.js';

export const schema = z.object({
  version: z.string().optional().describe('pnpm version to use: a release (12.23.0, or 12 for the newest 12.x), a range like ">=10" (any installed version inside it is kept, otherwise the newest release inside it is installed), "latest" (upgraded when a new release is out) or "current" (keeps the installed version). An installed pnpm is switched to it with pnpm self-update. Defaults to the latest release.'),
  globalEnvNodeVersion: z.string().optional().describe('Node.js version for pnpm to install and use as your global node (pnpm runtime set node -g), e.g. "22".'),
})
  .describe('Installs pnpm, a fast package manager for JavaScript that saves disk space, and can set the Node.js version it provides globally (pnpm runtime).');

export type PnpmConfig = z.infer<typeof schema>;

const PNPM_REGISTRY_URL = 'https://registry.npmjs.org/pnpm';

const exampleWithNode: ExampleConfig = {
  title: 'Install pnpm with a global Node.js version',
  description: 'Install a specific version of pnpm and activate a global Node.js version via pnpm env.',
  configs: [{
    type: 'pnpm',
    version: '10',
    globalEnvNodeVersion: '22.0.0',
  }]
}

export class Pnpm extends Resource<PnpmConfig> {
  getSettings(): ResourceSettings<PnpmConfig> {
    return {
      id: 'pnpm',
      operatingSystems: [OS.Darwin, OS.Linux],
      requires: { linux: ['curl'] },
      schema,
      parameterSettings: {
        version: {
          type: 'version',
          canModify: true,
          // plugin-core resolves ranges and keywords with these before create and modify, so they get a release number
          latest: async () => (await this.registryInfo()).latest,
          exists: (version) => this.releaseExists(version),
          releases: async () => (await this.registryInfo()).versions,
        },
        globalEnvNodeVersion: { stateful: new PnpmGlobalEnvStatefulParameter() }
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['node', 'javascript', 'package-manager'],
        homepage: 'https://pnpm.io',
        exampleConfigs: {
          example1: exampleWithNode,
        },
      },
    }
  }

  async refresh(parameters: Partial<PnpmConfig>, context: RefreshContext<PnpmConfig>): Promise<Partial<PnpmConfig> | Partial<PnpmConfig>[] | null> {
    const pty = getPty();

    const { status } = await pty.spawnSafe('which pnpm');
    if (status === 'error') {
      return null;
    }

    // Return a specific version if it's required from the user.
    if (parameters.version || context.commandType === 'import') {
      const { data } = await pty.spawn('pnpm --version');
      // plugin-core reports it as "latest", ">=10" and so on when it fits the config
      return { version: data.trim() }
    }
 
    return parameters;
  }

  async create(plan: CreatePlan<PnpmConfig>): Promise<void> {
    const specificVersion = plan.desiredConfig.version;

    await runInstallScript('https://get.pnpm.io/install.sh', {
      interactive: true,
      env: specificVersion ? { PNPM_VERSION: specificVersion } : undefined,
    });
  }

  async modify(pc: ParameterChange<PnpmConfig>, plan: ModifyPlan<PnpmConfig>): Promise<void> {
    if (pc.name !== 'version' || !plan.desiredConfig.version) {
      return;
    }

    // Switches the installed pnpm to the release, up or down. A release number: plugin-core resolved keywords and ranges
    await getPty().spawn(`pnpm self-update ${plan.desiredConfig.version}`, { interactive: true });
  }

  async destroy(plan: DestroyPlan<PnpmConfig>): Promise<void> {
    const $ = getPty();

    const expectedPnpmHome = Utils.isMacOS()
      ? path.join(os.homedir(), 'Library', 'pnpm')
      : path.join(os.homedir(), '.local', 'share', 'pnpm');

    const { data: pnpmLocation } = await $.spawn('which pnpm', { interactive: true });
    const actual = pnpmLocation.trim().toLowerCase();

    const expectedPnpmBin = path.join(expectedPnpmHome, 'bin', 'pnpm').toLowerCase();
    const expectedPnpmBinFallback = path.join(expectedPnpmHome, 'pnpm').toLowerCase();
    const isInstalledByScript = actual === expectedPnpmBin || actual === expectedPnpmBinFallback;
    const isInstalledByNpm = actual.includes('node_modules/.bin/pnpm') || actual.includes('node_modules/pnpm');
    const isInstalledByHomebrew = actual.includes('/homebrew/') || actual.includes('/linuxbrew/') || actual.includes('/opt/homebrew/');

    if (isInstalledByScript) {
      const { data: pnpmHome } = await $.spawnSafe('echo $PNPM_HOME', { interactive: true });
      await fs.rm(pnpmHome?.trim() || expectedPnpmHome, { recursive: true, force: true });

      const shellRc = Utils.getPrimaryShellRc();

      // `pnpm setup` owns this block and its formatting drifts between versions and platforms:
      // PNPM_HOME has been emitted with both double and single quotes, the PATH guard targets
      // either $PNPM_HOME or $PNPM_HOME/bin, and on Linux the trailing `# pnpm end` marker is not
      // always written. Remove the marked range first, then clean up structurally so a block with
      // no end marker does not survive.
      await FileUtils.removeBlockFromFile(shellRc, '# pnpm', '# pnpm end')
      await FileUtils.removeCaseStatementReferencing(shellRc, '$PNPM_HOME')
      await FileUtils.removeLineFromStartupFile(/^export PNPM_HOME=.*$/)
      await FileUtils.removeLineFromStartupFile('# pnpm')
      await FileUtils.removeLineFromStartupFile('# pnpm end')
    } else if (isInstalledByNpm) {
      await $.spawn('npm uninstall -g pnpm', { interactive: true });
    } else if (isInstalledByHomebrew) {
      await Utils.uninstallViaPkgMgr('pnpm');
    } else {
      throw new Error(`pnpm is installed at an unrecognized location: ${actual}. Please uninstall manually and re-run Codify`);
    }
  }

  private async registryInfo(): Promise<{ latest: string; versions: string[] }> {
    // The abbreviated metadata: dist-tags and the versions, without every release's package.json
    const response = await fetch(PNPM_REGISTRY_URL, { headers: { Accept: 'application/vnd.npm.install-v1+json' } });
    if (!response.ok) {
      throw new Error(`Unable to fetch the pnpm releases (${response.status})`);
    }

    const info = await response.json() as { 'dist-tags': Record<string, string>; versions: Record<string, unknown> };
    return { latest: info['dist-tags'].latest, versions: Object.keys(info.versions) };
  }

  private async releaseExists(version: string): Promise<boolean> {
    const response = await fetch(`${PNPM_REGISTRY_URL}/${encodeURIComponent(version)}`, { method: 'HEAD' });
    return response.ok;
  }
}
