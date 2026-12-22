import { ArrayStatefulParameter, ParameterSetting, Plan, SpawnStatus, getPty } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import path from 'node:path';

import { spawnToFile } from '../../../utils/spawn-to-file.js';
import type { PipxConfig } from './pipx.js';
import {
  InstalledPipxPackage,
  PipxPackage,
  injectCommand,
  installCommand,
  isSamePackage,
  packageName,
  parsePipxList,
  parseVenvMetadata,
  toConfigItems,
  uninstallCommand,
} from './pipx-utils.js';

/**
 * Apps installed with pipx install, each in its own virtual environment. In the default (declarative) mode only the
 * listed packages are managed: other apps installed with pipx are left alone.
 */
export class PipxPackagesParameter extends ArrayStatefulParameter<PipxConfig, PipxPackage> {
  override getSettings(): ParameterSetting {
    return {
      type: 'array',
      isElementEqual: (desired: PipxPackage, current: PipxPackage) => isSamePackage(desired, current),
      filterInStatelessMode: (desired: PipxPackage[], current: PipxPackage[]) =>
        current.filter((c) => desired.some((d) => packageName(d) === packageName(c))),
    };
  }

  override async refresh(desired: PipxPackage[] | null): Promise<PipxPackage[] | null> {
    const installed = await listInstalled();
    return installed === null ? null : toConfigItems(installed, desired);
  }

  override async addItem(item: PipxPackage): Promise<void> {
    const $ = getPty();
    const name = packageName(item);

    // A package whose options changed is installed again from scratch, so injected packages it no longer lists go
    const installed = await listInstalled();
    if (installed?.some((pkg) => pkg.name === name)) {
      await $.spawn(uninstallCommand(item), { interactive: true });
    }

    await $.spawn(installCommand(item), { interactive: true });
    const inject = injectCommand(item);
    if (inject) {
      await $.spawn(inject, { interactive: true });
    }
  }

  override async removeItem(item: PipxPackage, plan: Plan<PipxConfig>): Promise<void> {
    // Changing a package's options removes the old entry and adds the new one: addItem reinstalls it, so don't
    // uninstall a package the config still lists
    const stillWanted = (plan.desiredConfig?.packages ?? []).some((wanted) => packageName(wanted) === packageName(item));
    if (stillWanted && plan.desiredConfig !== null) {
      return;
    }

    await getPty().spawnSafe(uninstallCommand(item), { interactive: true });
  }
}

/**
 * The apps pipx installed. pipx list exits with 1 when one of its environments has a problem (one whose Python was
 * removed) but still prints the JSON, so the output counts and not the exit code. Older pipx versions stop with no
 * JSON at all on an environment made by a newer pipx: then each environment's pipx_metadata.json is read directly.
 */
async function listInstalled(): Promise<InstalledPipxPackage[] | null> {
  const { data, status } = await spawnToFile('pipx list --json', { interactive: true });
  const parsed = parsePipxList(data);
  if (parsed !== null) {
    return parsed;
  }

  const { data: venvsDir, status: envStatus } = await getPty().spawnSafe('pipx environment --value PIPX_LOCAL_VENVS', { interactive: true });
  const dir = venvsDir.trim().split('\n').at(-1)?.trim();
  if (envStatus !== SpawnStatus.SUCCESS || !dir?.startsWith('/')) {
    // pipx isn't installed (or doesn't answer)
    return status === SpawnStatus.SUCCESS ? [] : null;
  }

  const venvs = await fs.readdir(dir).catch(() => [] as string[]);
  const installed: InstalledPipxPackage[] = [];
  for (const venv of venvs) {
    const contents = await fs.readFile(path.join(dir, venv, 'pipx_metadata.json'), 'utf8').catch(() => '');
    const pkg = parseVenvMetadata(venv, contents);
    if (pkg) {
      installed.push(pkg);
    }
  }

  return installed;
}
