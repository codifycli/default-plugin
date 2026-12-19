import {
  ArrayStatefulParameter,
  isVersionRange,
  ParameterSetting,
  Plan,
  resolveVersion,
  Utils,
  versionMatches,
} from '@codifycli/plugin-core';
import { StringIndexedObject } from '@codifycli/schemas';

import {
  isClaimedBy,
  isVersionAlias,
  isStableVersion,
  newestVersion,
  normalizeVersions,
  VersionAlias,
  VersionMatches,
} from './version-aliases.js';

/**
 * Base class for the "list of installed versions" parameter of a version manager (nvm, fnm, pyenv, rbenv, goenv,
 * asdf, xcodes). It implements the version keywords and ranges once so that subclasses only describe how to talk to
 * their CLI:
 * - `latest` / `lts` (those in {@link supportedAliases}): the newest (LTS) release, rolling
 * - `current`: any installed version. Installs the newest LTS release (else the newest release) only when none is
 * - ranges (`>=22.12`, `^3.11`): any installed version inside it. Installs the newest LTS (else newest) release
 *   inside it otherwise: from {@link listAvailable} when the subclass implements it, else whichever of `lts` /
 *   `latest` falls inside the range (enough for minimums like `>=22.12`)
 *
 * Subclasses implement:
 * - {@link listInstalled}: concrete installed versions
 * - {@link resolveAlias}: the concrete version a keyword currently points to (the newest available release, falling
 *   back to installed versions when the remote can't be reached)
 * - {@link installVersion} / {@link uninstallVersion}: always called with concrete versions, never a keyword
 * - optionally {@link matchInstalled} for partial matching (`22` → `22.11.0`)
 *
 * The lookups (listInstalled, resolveAlias, matchInstalled) also run during apply, where the shell RC is not sourced
 * automatically: pass `{ interactive: true }` to every spawn in them or the version manager won't be on PATH.
 */
export abstract class VersionsParameter<C extends StringIndexedObject> extends ArrayStatefulParameter<C, string> {
  /** Keywords this version manager understands. Anything else is treated as a regular version string. */
  protected abstract readonly supportedAliases: readonly VersionAlias[];

  protected constructor(private readonly parameterKey: keyof C & string) {
    super();
  }

  /** The config key of this list (`nodeVersions`), so the sibling global / default parameter can read its ranges. */
  get key(): keyof C & string {
    return this.parameterKey;
  }

  getSettings(): ParameterSetting {
    return {
      type: 'array',
      itemType: 'version',
      // plugin-core labels the installed versions with the config's wording (strict equality is then correct),
      // resolves keywords with these hooks during the plan and caches the answers for an hour
      latest: (config) => this.resolveAlias('latest', [], config),
      ...(this.supportedAliases.includes('lts') ? { lts: (config: Partial<C>) => this.resolveAlias('lts', [], config) } : {}),
      isElementEqual: (desired: string, current: string) => desired === current,
    };
  }

  /** Concrete installed versions, or null if none can be found (the parameter doesn't exist). */
  protected abstract listInstalled(config: Partial<C>): Promise<null | string[]>;

  /** The concrete version `alias` currently points to, or null if it can't be determined. */
  protected abstract resolveAlias(alias: VersionAlias, installed: string[], config: Partial<C>): Promise<null | string>;

  protected abstract installVersion(version: string, config: Partial<C>): Promise<void>;

  protected abstract uninstallVersion(version: string, config: Partial<C>): Promise<void>;

  /**
   * Every release that can be installed, or null when the subclass can't list them. Only used to resolve a range
   * nothing installed fits; without it, ranges are resolved through `lts` / `latest`.
   */
  protected async listAvailable(_config: Partial<C>): Promise<null | string[]> {
    return null;
  }

  /**
   * Whether an installed version is the one a named entry (pyenv's pypy3.10, rbenv's jruby-9) refers to, by the tool's
   * own matching. For the sibling global / default parameter.
   */
  async matchesNamed(desired: string, installed: string, config: Partial<C>): Promise<boolean> {
    return (await this.matchInstalled(desired, [installed], config)) === installed;
  }

  /** The installed versions (concrete), [] when there are none. For the sibling global / default parameter. */
  async installedVersions(config: Partial<C>): Promise<string[]> {
    return (await this.listInstalled(config)) ?? [];
  }

  /** The keywords this list accepts, for suggestions: `latest`, `lts` where supported, then `current`. */
  get keywords(): string[] {
    return [...this.supportedAliases, 'current'];
  }

  /** The keyword `current` falls back to when nothing is installed: `lts` when the tool has LTS releases. */
  get fallbackAlias(): VersionAlias {
    return this.supportedAliases.includes('lts') ? 'lts' : 'latest';
  }

  /** The installed version that a desired (non keyword) entry refers to. Defaults to exact matching. */
  protected async matchInstalled(desired: string, installed: string[], _config: Partial<C>): Promise<null | string> {
    return installed.includes(desired) ? desired : null;
  }

  override async refresh(desired: null | string[], config: Partial<C>): Promise<null | string[]> {
    const installed = await this.listInstalled(config);
    if (installed === null) {
      return null;
    }

    // plugin-core reports installed versions with the config's wording where they fit it (keywords, ranges, release
    // numbers). Named entries (pyenv's pypy3.10) are matched here, since only the tool knows what they cover.
    const named = (desired ?? []).filter((d) => !this.isAlias(d) && d !== 'current' && !isVersionRange(d) && !isStableVersion(d));
    if (named.length === 0) {
      return installed;
    }

    const matches = await this.resolveMatches(named, installed, config);
    return normalizeVersions(installed, named, matches);
  }

  override async addItem(item: string, plan: Plan<C>): Promise<void> {
    const config = plan.desiredConfig ?? plan.currentConfig ?? {};

    if (!this.isAlias(item) && item !== 'current' && !isVersionRange(item)) {
      await this.installVersion(item, config);
      return;
    }

    const installed = (await this.listInstalled(config)) ?? [];
    if (item === 'current' && installed.length > 0) {
      return;
    }

    const target = await this.resolveToInstall(item, installed, config);
    if (!installed.includes(target)) {
      await this.installVersion(target, config);
    }
  }

  /**
   * The release to install for a keyword or range: `current` and ranges go through {@link fallbackAlias}, or
   * {@link listAvailable} for a range when the subclass can list releases.
   */
  async resolveToInstall(item: string, installed: string[], config: Partial<C>): Promise<string> {
    if (this.isAlias(item) || item === 'current') {
      const alias: VersionAlias = this.isAlias(item) ? item : this.fallbackAlias;
      const target = await this.resolveAlias(alias, installed, config);
      if (!target) {
        throw new Error(`Unable to resolve "${item}" to a version. Check the network connection and try again.`);
      }

      return target;
    }

    const available = await this.listAvailable(config);
    if (available && available.length > 0) {
      const target = resolveVersion(item, { releases: available });
      if (!target) {
        throw new Error(`No release matches "${item}".`);
      }

      return target;
    }

    for (const alias of [...this.supportedAliases].sort((a) => (a === 'lts' ? -1 : 1))) {
      const target = await this.resolveAlias(alias, installed, config);
      if (target && versionMatches(item, target)) {
        return target;
      }
    }

    throw new Error(`Unable to find a release for "${item}": neither ${this.supportedAliases.map((a) => `"${a}"`).join(' nor ')} falls inside it. Use a version number instead.`);
  }

  override async removeItem(item: string, plan: Plan<C>): Promise<void> {
    const config = plan.currentConfig ?? plan.desiredConfig ?? {};
    const installed = (await this.listInstalled(config)) ?? [];

    const remaining = ((plan.desiredConfig?.[this.parameterKey] ?? []) as string[]).filter((v) => v !== item);
    const matches = await this.resolveMatches([item, ...remaining], installed, config);

    const version = matches[item];
    if (!version) {
      console.warn(`Unable to find an installed version for "${item}". Skipping uninstall.`);
      return;
    }

    if (isClaimedBy(version, remaining, matches)) {
      Utils.log(`Version ${version} is still required by another entry. Skipping uninstall of "${item}".`);
      return;
    }

    await this.uninstallVersion(version, config);
  }

  /**
   * Resolves a value that may be a keyword to a concrete version (other values are returned as is). For use by
   * sibling parameters such as a global / default version so they resolve keywords exactly like the versions list.
   */
  async resolveKeyword(value: string, config: Partial<C>): Promise<null | string> {
    if (!this.isAlias(value) && value !== 'current' && !isVersionRange(value)) {
      return value;
    }

    const installed = (await this.listInstalled(config)) ?? [];
    if (value === 'current' || isVersionRange(value)) {
      const fitting = installed.filter((v) => versionMatches(value, v));
      return newestVersion(fitting) ?? this.resolveToInstall(value, installed, config).catch(() => null);
    }

    return this.resolveAlias(value as VersionAlias, installed, config);
  }

  isAlias(value: string): value is VersionAlias {
    return isVersionAlias(value, this.supportedAliases);
  }

  private async resolveMatches(entries: string[], installed: string[], config: Partial<C>): Promise<VersionMatches> {
    const unique = Array.from(new Set(entries));
    const resolved = await Promise.all(unique.map(async (entry) => {
      let target: null | string;
      if (this.isAlias(entry)) {
        target = await this.resolveAlias(entry, installed, config);
      } else if (entry === 'current' || isVersionRange(entry)) {
        // Any installed version fits current; a range takes the newest installed version inside it
        target = newestVersion(installed.filter((v) => versionMatches(entry, v)));
      } else {
        target = await this.matchInstalled(entry, installed, config);
      }

      // Only installed versions count as a match (an alias may point to a release that isn't installed yet).
      return [entry, target && installed.includes(target) ? target : null] as const;
    }));

    return Object.fromEntries(resolved);
  }
}
