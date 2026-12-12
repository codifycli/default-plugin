import { PackageManager, SpawnStatus, Utils, getPty } from '@codifycli/plugin-core';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { downloadFile } from '../../utils/download.js';
import { FileUtils } from '../../utils/file-utils.js';
import { shellArg } from '../../utils/shell-escape.js';
import { composerPathLine, parseBinDir } from './php-utils.js';

/** Composer never stops to ask a question: an apply has nobody to answer it */
export const COMPOSER_ENV = { COMPOSER_NO_INTERACTION: '1' };

const OFFICIAL_INSTALL_PATH = '/usr/local/bin/composer';

export async function isComposerInstalled(): Promise<boolean> {
  const { status } = await getPty().spawnSafe('which composer', { interactive: true });
  return status === SpawnStatus.SUCCESS;
}

/**
 * Installs Composer with the package manager. Where it has no composer package (RHEL and its clones without EPEL)
 * Composer's own installer is used, checked against the signature Composer publishes.
 */
export async function installComposer(): Promise<void> {
  if (await isComposerInstalled()) {
    return;
  }

  if (Utils.isMacOS()) {
    await Utils.installViaPkgMgr('composer', undefined, PackageManager.BREW);
    return;
  }

  try {
    await Utils.installViaPkgMgr('composer');
  } catch {
    Utils.log(`Your package manager has no composer package, so Codify is installing Composer with its official installer to ${OFFICIAL_INSTALL_PATH}.`);
    await installWithOfficialInstaller();
  }
}

export async function uninstallComposer(): Promise<void> {
  if (await FileUtils.fileExists(OFFICIAL_INSTALL_PATH) && !Utils.isMacOS()) {
    await getPty().spawn(`rm -f ${shellArg(OFFICIAL_INSTALL_PATH)}`, { requiresRoot: true });
    return;
  }

  await (Utils.isMacOS()
    ? Utils.uninstallViaPkgMgr('composer', undefined, PackageManager.BREW)
    : Utils.uninstallViaPkgMgr('composer'));

  const { data, status } = await getPty().spawnSafe('command -v composer', { interactive: true });
  if (status === SpawnStatus.SUCCESS && data.trim()) {
    Utils.log(`Leaving Composer at ${data.trim()}: it wasn't installed by your package manager or by Codify. Remove it the way you installed it.`);
  }
}

async function installWithOfficialInstaller(): Promise<void> {
  const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-composer-'));
  try {
    const installer = path.join(temporaryDir, 'composer-setup.php');
    const signature = path.join(temporaryDir, 'installer.sig');
    await downloadFile('https://getcomposer.org/installer', installer);
    await downloadFile('https://composer.github.io/installer.sig', signature);

    const expected = (await fs.readFile(signature, 'utf8')).trim();
    const actual = createHash('sha384').update(await fs.readFile(installer)).digest('hex');
    if (expected !== actual) {
      throw new Error('The Composer installer did not match its published signature, so Codify did not run it. Try again later.');
    }

    await getPty().spawn(
      `php ${shellArg(installer)} --install-dir=${shellArg(path.dirname(OFFICIAL_INSTALL_PATH))} --filename=composer`,
      { requiresRoot: true, env: COMPOSER_ENV },
    );
  } finally {
    await fs.rm(temporaryDir, { recursive: true, force: true });
  }
}

/** Composer's global bin folder: ~/.composer/vendor/bin, or ~/.config/composer/vendor/bin on most Linux systems */
async function composerBinDir(): Promise<string | undefined> {
  const { data, status } = await getPty().spawnSafe('composer global config bin-dir --absolute', {
    interactive: true,
    env: COMPOSER_ENV,
  });
  return status === SpawnStatus.SUCCESS ? parseBinDir(data) : undefined;
}

/** Puts Composer's global bin folder on PATH, so tools like `laravel` run after a composer global require */
export async function addComposerBinToPath(): Promise<void> {
  const binDir = await composerBinDir();
  if (!binDir) {
    return;
  }

  const line = composerPathLine(binDir, os.homedir());
  const shellRc = Utils.getPrimaryShellRc();
  const contents = (await FileUtils.fileExists(shellRc)) ? await fs.readFile(shellRc, 'utf8') : '';
  if (!contents.includes(line)) {
    await FileUtils.addToStartupFile(line);
  }
}

export async function removeComposerBinFromPath(): Promise<void> {
  const binDir = await composerBinDir();
  if (!binDir) {
    return;
  }

  const line = composerPathLine(binDir, os.homedir());
  for (const file of Utils.getShellRcFiles()) {
    // eslint-disable-next-line no-await-in-loop
    if ((await FileUtils.fileExists(file)) && (await fs.readFile(file, 'utf8')).includes(line)) {
      // eslint-disable-next-line no-await-in-loop
      await FileUtils.removeLineFromFile(file, line);
    }
  }
}
