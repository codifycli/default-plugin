import {
  ExampleConfig,
  PackageManager,
  Resource,
  ResourceSettings,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory, StringIndexedObject } from '@codifycli/schemas';
import fs from 'node:fs/promises';

import { requiresOnMacOS } from '../../utils/requires.js';

export const UTM_APP_PATH = '/Applications/UTM.app';
const LSREGISTER = '/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister';

const schema = z
  .object({})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/utm/README.md' })
  .describe('Installs UTM, the free app for running macOS, Linux and Windows virtual machines on a Mac with QEMU or Apple Virtualization, and its utmctl command line tool. macOS only.');

export type UtmConfig = z.infer<typeof schema> & StringIndexedObject;

const exampleBasic: ExampleConfig = {
  title: 'Install UTM',
  description: 'Install the UTM app and the utmctl command so you can create and run virtual machines on your Mac.',
  configs: [{
    type: 'utm',
    os: ['macOS'],
  }],
};

const exampleWithVm: ExampleConfig = {
  title: 'UTM with an Ubuntu VM',
  description: 'Install UTM and create an Ubuntu Desktop virtual machine with the installer attached, ready to boot.',
  configs: [
    { type: 'utm', os: ['macOS'] },
    {
      type: 'utm-vm',
      vmName: 'Ubuntu',
      iso: 'https://cdimage.ubuntu.com/releases/26.04/release/ubuntu-26.04.1-desktop-arm64.iso',
      memory: 8192,
      cpuCores: 4,
      diskSize: 64,
      running: true,
      os: ['macOS'],
    },
  ],
};

export class UtmResource extends Resource<UtmConfig> {
  getSettings(): ResourceSettings<UtmConfig> {
    return {
      id: 'utm',
      requires: requiresOnMacOS('homebrew'),
      operatingSystems: [OS.Darwin],
      schema,
      registry: {
        category: ResourceCategory.CONTAINERS_VMS,
        keywords: ['virtual-machines', 'vm', 'qemu', 'virtualization', 'emulator', 'linux', 'windows'],
        homepage: 'https://mac.getutm.app',
        alternatives: ['tart'],
        exampleConfigs: {
          example1: exampleBasic,
          example2: exampleWithVm,
        },
      },
    };
  }

  async refresh(): Promise<Partial<UtmConfig> | null> {
    try {
      await fs.access(UTM_APP_PATH);
    } catch {
      return null;
    }

    return {};
  }

  async create(): Promise<void> {
    // The cask also links utmctl into Homebrew's bin folder
    await Utils.installViaPkgMgr('utm', { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW);

    // Register the app with Launch Services right away. Until then utmctl (and AppleScript asking for "UTM" by name)
    // can't find it, which breaks a utm-vm applied right after.
    await getPty().spawnSafe(`${LSREGISTER} -f "${UTM_APP_PATH}"`);
  }

  async destroy(): Promise<void> {
    try {
      await Utils.uninstallViaPkgMgr('utm', { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW);
    } catch {
      // Installed from the App Store or the website: remove the app directly below
    }

    await getPty().spawnSafe(`rm -rf "${UTM_APP_PATH}"`);
    Utils.log('Kept your UTM virtual machines in ~/Library/Containers/com.utmapp.UTM. Delete that folder to remove them too.');
  }
}
