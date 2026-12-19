import {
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
import os from 'node:os';
import path from 'node:path';

import { downloadFile } from '../../utils/download.js';
import { exampleFirebaseDistribution } from './examples.js';

const LINUX_BIN_DIR = path.join(os.homedir(), '.local', 'bin');
const LINUX_BINARY = path.join(LINUX_BIN_DIR, 'firebase');
const LINUX_DOWNLOAD_URL = 'https://firebase.tools/bin/linux/latest';

export const schema = z
  .object({})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/firebase/README.md' })
  .describe('Installs the Firebase CLI (firebase), Google\'s command line tool for Firebase projects, apps, hosting and App Distribution. Homebrew on macOS, Google\'s standalone binary on Linux.');

export type FirebaseCliConfig = z.infer<typeof schema>;

const exampleInstall: ExampleConfig = {
  title: 'Install the Firebase CLI and log in',
  description: 'Installs the firebase command and logs it in to your Google account through the browser.',
  configs: [
    { type: 'firebase-cli' },
    { type: 'firebase-auth' },
  ],
};

export class FirebaseCliResource extends Resource<FirebaseCliConfig> {
  getSettings(): ResourceSettings<FirebaseCliConfig> {
    return {
      id: 'firebase-cli',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      requires: { macOS: ['homebrew'] },
      registry: {
        category: ResourceCategory.CLOUD_INFRASTRUCTURE,
        keywords: ['firebase', 'firebase-tools', 'google', 'app-distribution', 'hosting'],
        homepage: 'https://firebase.google.com/docs/cli',
        exampleConfigs: {
          example1: exampleInstall,
          example2: exampleFirebaseDistribution,
        },
      },
    };
  }

  async refresh(): Promise<Partial<FirebaseCliConfig> | null> {
    const { status } = await getPty().spawnSafe('firebase --version');
    return status === SpawnStatus.SUCCESS ? {} : null;
  }

  async create(): Promise<void> {
    if (Utils.isMacOS()) {
      await Utils.installViaPkgMgr('firebase-cli', undefined, PackageManager.BREW);
      return;
    }

    // Google only builds the standalone binary for x86_64 Linux
    if (os.arch() !== 'x64') {
      throw new Error('The Firebase CLI binary is only built for x86_64 Linux. On ARM, install Node.js (for example with nvm) and run `npm install -g firebase-tools`.');
    }

    await fs.mkdir(LINUX_BIN_DIR, { recursive: true });
    await downloadFile(LINUX_DOWNLOAD_URL, LINUX_BINARY);
    await fs.chmod(LINUX_BINARY, 0o755);
    await FileUtils.addPathToShellRc(LINUX_BIN_DIR, true);
  }

  async destroy(): Promise<void> {
    if (Utils.isMacOS()) {
      await Utils.uninstallViaPkgMgr('firebase-cli', undefined, PackageManager.BREW);
    } else {
      await fs.rm(LINUX_BINARY, { force: true });
    }

    Utils.log('Kept your Firebase login in ~/.config/configstore/firebase-tools.json. Run `firebase logout` before uninstalling to remove it, or delete the file.');
  }
}
