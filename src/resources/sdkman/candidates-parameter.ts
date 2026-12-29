import { ArrayStatefulParameter, ParameterSetting, Plan, getPty } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import path from 'node:path';

import { shellArg } from '../../utils/shell-escape.js';
import type { SdkmanConfig } from './sdkman.js';
import { sdkmanBash } from './sdkman-bash.js';
import {
  InstalledCandidates,
  SdkmanCandidate,
  candidateName,
  candidateVersion,
  candidatesDir,
  installCommand,
  isSameCandidate,
  sdkScript,
  sdkmanDir,
  toConfigItems,
  versionFolders,
} from './sdkman-utils.js';

/**
 * SDKs installed with sdk install (Java, Gradle, Maven, Kotlin...). In the default (declarative) mode only the listed
 * candidates are managed: other SDKs installed with SDKMAN are left alone.
 */
export class SdkmanCandidatesParameter extends ArrayStatefulParameter<SdkmanConfig, SdkmanCandidate> {
  override getSettings(): ParameterSetting {
    return {
      type: 'array',
      isElementEqual: (desired: SdkmanCandidate, current: SdkmanCandidate) => isSameCandidate(desired, current),
      filterInStatelessMode: (desired: SdkmanCandidate[], current: SdkmanCandidate[]) =>
        current.filter((c) => desired.some((d) => isSameCandidate(d, c))),
    };
  }

  override async refresh(desired: SdkmanCandidate[] | null): Promise<SdkmanCandidate[] | null> {
    const installed = await listInstalled(sdkmanDir());
    return installed === null ? null : toConfigItems(installed, desired);
  }

  override async addItem(item: SdkmanCandidate): Promise<void> {
    const dir = sdkmanDir();
    const installed = await listInstalled(dir);
    const versions = installed?.get(candidateName(item)) ?? [];
    const version = candidateVersion(item);
    if (version === undefined ? versions.length > 0 : versions.includes(version)) {
      return;
    }

    const bash = await sdkmanBash(true);
    await getPty().spawn(`${bash === 'bash' ? 'bash' : shellArg(bash)} -c ${shellArg(sdkScript(dir, [installCommand(item)]))}`);
  }

  override async removeItem(item: SdkmanCandidate, plan: Plan<SdkmanConfig>): Promise<void> {
    const dir = sdkmanDir();
    const name = candidateName(item);
    const version = candidateVersion(item);

    // A version the config still asks for (a plain name next to it, for example) stays
    // (or a plain name whose candidate the config still lists with a version)
    const stillWanted = (plan.desiredConfig?.candidates ?? []).some((wanted) =>
      candidateName(wanted) === name && (version === undefined || isSameCandidate(wanted, item)));
    if (stillWanted) {
      return;
    }

    const candidateDir = path.join(candidatesDir(dir), name);
    if (version === undefined) {
      // A plain name stands for the whole candidate: every version of it goes
      await fs.rm(candidateDir, { recursive: true, force: true });
      return;
    }

    await fs.rm(path.join(candidateDir, version), { recursive: true, force: true });

    // `current` is a link to the default version. Point it at another installed version, or remove it.
    const current = path.join(candidateDir, 'current');
    const target = await fs.readlink(current).catch(() => undefined);
    if (target !== undefined && path.basename(target) === version) {
      await fs.rm(current, { force: true });
      const remaining = versionFolders(await fs.readdir(candidateDir).catch(() => [] as string[]));
      if (remaining.length > 0) {
        await fs.symlink(path.join(candidateDir, remaining.at(-1)!), current);
      }
    }

    const left = versionFolders(await fs.readdir(candidateDir).catch(() => [] as string[]));
    if (left.length === 0) {
      await fs.rm(candidateDir, { recursive: true, force: true });
    }
  }
}

/** Installed versions by candidate, or null when SDKMAN isn't installed */
export async function listInstalled(dir: string): Promise<InstalledCandidates | null> {
  const exists = await fs.access(path.join(dir, 'bin', 'sdkman-init.sh')).then(() => true, () => false);
  if (!exists) {
    return null;
  }

  const result: InstalledCandidates = new Map();
  const names = await fs.readdir(candidatesDir(dir)).catch(() => [] as string[]);
  for (const name of names) {
    const versions = versionFolders(await fs.readdir(path.join(candidatesDir(dir), name)).catch(() => [] as string[]));
    if (versions.length > 0) {
      result.set(name, versions);
    }
  }

  return result;
}
