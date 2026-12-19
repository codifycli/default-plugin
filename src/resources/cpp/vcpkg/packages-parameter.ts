import { ArrayStatefulParameter, getPty, Plan, SpawnStatus } from '@codifycli/plugin-core';
import path from 'node:path';

import type { VcpkgConfig } from './vcpkg.js';
import { defaultTriplet, isSamePackage, parseVcpkgList } from './vcpkg-utils.js';
import { shellArg } from '../../../utils/shell-escape.js';
import { untildify } from '../../../utils/untildify.js';

export const DEFAULT_VCPKG_DIRECTORY = '~/vcpkg';

export function vcpkgRoot(config: Partial<VcpkgConfig>): string {
  return path.resolve(untildify(config.directory ?? DEFAULT_VCPKG_DIRECTORY));
}

function triplet(): string {
  return defaultTriplet(process.platform, process.arch, process.env);
}

/** Libraries installed in classic mode (vcpkg install fmt), shared by every project on the machine. */
export class VcpkgPackagesParameter extends ArrayStatefulParameter<VcpkgConfig, string> {
  override getSettings() {
    return {
      type: 'array' as const,
      isElementEqual: (desired: string, current: string) => isSamePackage(desired, current, triplet()),
    };
  }

  async refresh(_desired: string[] | null, config: Partial<VcpkgConfig>): Promise<string[] | null> {
    const $ = getPty();
    const { status, data } = await $.spawnSafe(`${vcpkgBinary(config)} list`);
    return status === SpawnStatus.SUCCESS ? parseVcpkgList(data, triplet()) : [];
  }

  async addItem(item: string, plan: Plan<VcpkgConfig>): Promise<void> {
    const $ = getPty();
    await $.spawn(`${vcpkgBinary(plan.desiredConfig ?? {})} install ${shellArg(item)}`, {
      cwd: vcpkgRoot(plan.desiredConfig ?? {}),
      interactive: true,
    });
  }

  async removeItem(item: string, plan: Plan<VcpkgConfig>): Promise<void> {
    const $ = getPty();
    const config = plan.desiredConfig ?? plan.currentConfig ?? {};
    // --recurse also removes the installed packages that depend on this one, which vcpkg otherwise refuses to do.
    await $.spawn(`${vcpkgBinary(config)} remove --recurse ${shellArg(item)}`, {
      cwd: vcpkgRoot(config),
      interactive: true,
    });
  }
}

function vcpkgBinary(config: Partial<VcpkgConfig>): string {
  return shellArg(path.join(vcpkgRoot(config), 'vcpkg'));
}
