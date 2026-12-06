import { CreatePlan, Resource, ResourceSettings, SpawnStatus, getPty, Utils, FileUtils, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory, ResourceConfig } from '@codifycli/schemas';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { MacportsInstallParameter, PortPackage } from './install-parameter.js';
import { requiresOnMacOS } from '../../utils/requires.js';

export const schema = z.object({
  install: z.array(z.union([z.string(), z.looseObject({
    name: z.string().describe('The package name.'),
    version: z.string().optional().describe('The version to install. Omit for the latest version.'),
  })])).optional().describe('Ports to install: a name, or an object with a name and a version.'),
})
  .describe('Installs MacPorts, a package manager for macOS, and the ports (packages) you list. macOS only.');

const MACPORTS_DOWNLOAD_LINKS: Record<string, string> = {
  '26': 'https://github.com/macports/macports-base/releases/download/v2.11.6/MacPorts-2.11.6-26-Tahoe.pkg',
  '15': 'https://github.com/macports/macports-base/releases/download/v2.10.5/MacPorts-2.10.5-15-Sequoia.pkg',
  '14': 'https://github.com/macports/macports-base/releases/download/v2.10.5/MacPorts-2.10.5-14-Sonoma.pkg',
  '13': 'https://github.com/macports/macports-base/releases/download/v2.10.5/MacPorts-2.10.5-13-Ventura.pkg',
  '12': 'https://github.com/macports/macports-base/releases/download/v2.10.5/MacPorts-2.10.5-12-Monterey.pkg',
  '11': 'https://github.com/macports/macports-base/releases/download/v2.10.5/MacPorts-2.10.5-11-BigSur.pkg',
  '10': 'https://github.com/macports/macports-base/releases/download/v2.10.5/MacPorts-2.10.5-10.15-Catalina.pkg',
  '9': 'https://github.com/macports/macports-base/releases/download/v2.10.5/MacPorts-2.10.5-10.14-Mojave.pkg',
  '8': 'https://github.com/macports/macports-base/releases/download/v2.10.5/MacPorts-2.10.5-10.13-HighSierra.pkg',
  '7': 'https://github.com/macports/macports-base/releases/download/v2.10.5/MacPorts-2.10.5-10.12-Sierra.pkg',
  '6': 'https://github.com/macports/macports-base/releases/download/v2.10.5/MacPorts-2.10.5-10.11-ElCapitan.pkg',
}

export type MacportsConfig = z.infer<typeof schema>;

export class MacportsResource extends Resource<MacportsConfig> {

  override getSettings(): ResourceSettings<MacportsConfig> {
    return {
      id: 'macports',
      category: ResourceCategory.PACKAGE_MANAGERS,
      keywords: ['port', 'macos'],
      homepage: 'https://www.macports.org',
      requires: requiresOnMacOS('xcode-tools'),
      operatingSystems: [OS.Darwin],
      schema,
      primaryParameters: ['install'],
      importAndDestroy: { destroyItemParameters: ['install'] },
      parameterSettings: {
        install: { stateful: new MacportsInstallParameter() }
      }
    };
  }

  override async refresh(parameters: Partial<MacportsConfig>): Promise<Partial<MacportsConfig> | null> {
    const $ = getPty();

    const homebrewInfo = await $.spawnSafe('which port');
    if (homebrewInfo.status === SpawnStatus.ERROR) {
      return null;
    }

    return parameters;
  }

  override async create(plan: CreatePlan<MacportsConfig>): Promise<void> {
    const $ = getPty();
    const macOSVersion = (await $.spawn('sw_vers --productVersion'))?.data?.split('.')?.at(0);
    if (!macOSVersion) {
      throw new Error('Unable to determine macOS version');
    }

    const installerUrl = MACPORTS_DOWNLOAD_LINKS[macOSVersion];
    if (!installerUrl) {
      throw new Error(`Your current macOS version ${macOSVersion} is not supported. Only ${Object.keys(MACPORTS_DOWNLOAD_LINKS)} is supported`);
    }

    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-macports'));
    const installerPath = path.join(tmpDir, 'installer.pkg')

    Utils.log(`Downloading macports installer ${installerUrl}`)
    await FileUtils.downloadFile(installerUrl, installerPath);

    await $.spawn(`installer -pkg "${installerPath}" -target /;`, { requiresRoot: true })

    await FileUtils.addToShellRc('')
    await FileUtils.addToShellRc('export PATH=/opt/local/bin:/opt/local/sbin:$PATH')
  }

  override async destroy(): Promise<void> {
    const $ = getPty();
    await $.spawnSafe('port -fp uninstall installed', { requiresRoot: true, interactive: true });
    await $.spawnSafe('dscl . -delete /Users/macports', { requiresRoot: true });
    await $.spawnSafe('dscl . -delete /Groups/macports', { requiresRoot: true });
    await $.spawnSafe('rm -rf \\\n' +
      '    /opt/local \\\n' +
      '    /Applications/DarwinPorts \\\n' +
      '    /Applications/MacPorts \\\n' +
      '    /Library/LaunchDaemons/org.macports.* \\\n' +
      '    /Library/Receipts/DarwinPorts*.pkg \\\n' +
      '    /Library/Receipts/MacPorts*.pkg \\\n' +
      '    /Library/StartupItems/DarwinPortsStartup \\\n' +
      '    /Library/Tcl/darwinports1.0 \\\n' +
      '    /Library/Tcl/macports1.0 \\\n' +
      '    ~/.macports', { requiresRoot: true })

    await FileUtils.removeLineFromShellRc('export PATH=/opt/local/bin:/opt/local/sbin:$PATH');

  }

}
