import { ArrayStatefulParameter, FileUtils, Plan } from '@codifycli/plugin-core';

import type { SublimeTextConfig } from './sublime-text.js';
import {
  editSublimeSettings,
  packageControlPackagePath,
  packageControlSettingsPath,
  readSublimeSettings,
} from './sublime-settings.js';

const PACKAGE_CONTROL = 'Package Control';
const PACKAGE_CONTROL_URL = 'https://github.com/wbond/package_control/releases/latest/download/Package.Control.sublime-package';

/**
 * Packages from Package Control, kept in the `installed_packages` list of Package Control.sublime-settings. Package
 * Control installs the packages missing from that list, and removes the ones it installed that aren't in it anymore,
 * the next time Sublime Text starts.
 */
export class SublimePackagesParameter extends ArrayStatefulParameter<SublimeTextConfig, string> {
  async refresh(): Promise<null | string[]> {
    const settings = await readSublimeSettings(packageControlSettingsPath());
    return installedPackages(settings).filter((p) => p !== PACKAGE_CONTROL);
  }

  async addItem(item: string, _plan: Plan<SublimeTextConfig>): Promise<void> {
    await installPackageControl();
    await editSublimeSettings(packageControlSettingsPath(), (settings) => {
      settings.installed_packages = sorted([...installedPackages(settings), PACKAGE_CONTROL, item]);
    });
  }

  async removeItem(item: string, _plan: Plan<SublimeTextConfig>): Promise<void> {
    await editSublimeSettings(packageControlSettingsPath(), (settings) => {
      settings.installed_packages = installedPackages(settings).filter((p) => p !== item);
    });
  }
}

function installedPackages(settings: null | Record<string, unknown>): string[] {
  const list = settings?.installed_packages;
  return Array.isArray(list) ? list.filter((p): p is string => typeof p === 'string') : [];
}

// Package Control keeps the list sorted, case-insensitively
function sorted(packages: string[]): string[] {
  return [...new Set(packages)].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
}

async function installPackageControl(): Promise<void> {
  const target = packageControlPackagePath();
  if (await FileUtils.fileExists(target)) {
    return;
  }

  await FileUtils.downloadFile(PACKAGE_CONTROL_URL, target);
}
