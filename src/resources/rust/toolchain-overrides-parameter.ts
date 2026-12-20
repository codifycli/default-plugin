import { ParameterSetting, Plan, StatefulParameter, getPty } from '@codifycli/plugin-core';
import os from 'node:os';
import path from 'node:path';

import { RustConfig } from './rust-resource.js';
import { shellArg } from '../../utils/shell-escape.js';

export interface ToolchainOverride {
  directory: string;
  toolchain: string;
}

/** An absolute path: rustup stores the path of a folder that doesn't exist yet exactly as it was written. */
export function absoluteDirectory(directory: string): string {
  const expanded = directory === '~' || directory.startsWith('~/') ? path.join(os.homedir(), directory.slice(1)) : directory;
  return path.resolve(expanded);
}

/**
 * `rustup override list`: `<path>\t<toolchain>` per line, with ` (not a directory)` after a path that doesn't exist.
 * Prints "no overrides" when there are none.
 */
export function parseOverrideList(output: string): ToolchainOverride[] {
  return output.split('\n')
    .map((line) => line.replace(/\r$/, ''))
    .filter((line) => line.includes('\t'))
    .map((line) => {
      const tab = line.lastIndexOf('\t');
      const directory = line.slice(0, tab).replace(/\s+\(not a directory\)\s*$/, '').trimEnd();
      return { directory, toolchain: line.slice(tab + 1).trim() };
    })
    .filter((o) => o.directory && o.toolchain);
}

/** `1.99.1` matches the installed `1.99.1-x86_64-unknown-linux-gnu`; a full name matches itself. */
export function toolchainMatches(desired: string, current: string): boolean {
  return current === desired || current.startsWith(`${desired}-`);
}

export function sameDirectory(a: string, b: string): boolean {
  const left = absoluteDirectory(a);
  const right = absoluteDirectory(b);
  return process.platform === 'darwin' ? left.toLowerCase() === right.toLowerCase() : left === right;
}

/**
 * Per-folder toolchains (`rustup override set <toolchain> --path <folder>`): cargo and rustc in that folder use the
 * pinned toolchain, everywhere else the default stays. Only the folders in the config are managed.
 */
export class ToolchainOverridesParameter extends StatefulParameter<RustConfig, ToolchainOverride[]> {
  getSettings(): ParameterSetting {
    return {
      type: 'array',
      isElementEqual: (desired: ToolchainOverride, current: ToolchainOverride) =>
        sameDirectory(desired.directory, current.directory) && toolchainMatches(desired.toolchain, current.toolchain),
      filterInStatelessMode: (desired: ToolchainOverride[], current: ToolchainOverride[]) =>
        current.filter((c) => desired.some((d) => sameDirectory(d.directory, c.directory))),
    };
  }

  async refresh(desired: ToolchainOverride[] | null): Promise<ToolchainOverride[] | null> {
    const $ = getPty();
    const { data } = await $.spawnSafe('rustup override list', { interactive: true });
    const current = parseOverrideList(data ?? '');

    // Report a current override in the config's own wording, so a plan converges
    return current.map((c) => {
      const match = desired?.find((d) => sameDirectory(d.directory, c.directory) && toolchainMatches(d.toolchain, c.toolchain));
      return match ?? c;
    });
  }

  async add(overrides: ToolchainOverride[]): Promise<void> {
    for (const override of overrides) await this.set(override);
  }

  async modify(newValue: ToolchainOverride[], previousValue: ToolchainOverride[], plan: Plan<RustConfig>): Promise<void> {
    const toSet = newValue.filter((n) => !previousValue.some((p) =>
      sameDirectory(n.directory, p.directory) && toolchainMatches(n.toolchain, p.toolchain)));
    const toUnset = previousValue.filter((p) => !newValue.some((n) => sameDirectory(n.directory, p.directory)));

    if (plan.isStateful) {
      for (const override of toUnset) await this.unset(override);
    }
    for (const override of toSet) await this.set(override);
  }

  async remove(overrides: ToolchainOverride[]): Promise<void> {
    for (const override of overrides) await this.unset(override);
  }

  private async set(override: ToolchainOverride): Promise<void> {
    const $ = getPty();
    // Installed explicitly: a toolchain rustup would only fetch on first use makes that first build slow and offline
    // builds fail. The folder may not exist yet (the project is cloned later in the same apply)
    await $.spawn(`rustup toolchain install ${shellArg(override.toolchain)}`, { interactive: true });
    await $.spawn(`rustup override set ${shellArg(override.toolchain)} --path ${shellArg(absoluteDirectory(override.directory))}`, { interactive: true });
  }

  private async unset(override: ToolchainOverride): Promise<void> {
    const $ = getPty();
    // Leaves the toolchain installed: other folders or projects may use it
    await $.spawn(`rustup override unset --path ${shellArg(absoluteDirectory(override.directory))}`, { interactive: true });
  }
}
