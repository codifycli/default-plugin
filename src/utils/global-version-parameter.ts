import {
  isVersionRange,
  ParameterSetting,
  Plan,
  StatefulParameter,
  Utils,
  versionMatches,
} from '@codifycli/plugin-core';
import { StringIndexedObject } from '@codifycli/schemas';

import { isStableVersion, newestVersion, stripV } from './version-aliases.js';
import { VersionsParameter } from './versions-parameter.js';

/**
 * Base class for a version manager's global / default version parameter (`nvm alias default`, `pyenv global`, ...).
 *
 * Accepts the same keywords and ranges as the sibling versions list and resolves them through it, so both parameters
 * always agree on what a keyword means:
 * - `latest` / `lts`: the version that keyword resolves to now
 * - `current`: keep the default as it is, unless a range in the versions list rules it out (wrangler needs
 *   `>=22.12` and the default is 20). Then the newest installed version that fits every range becomes the default.
 *   With no default, the newest installed version (or the LTS / newest release) becomes the default
 * - a range: the default when it's inside it (and inside the list's ranges), else the newest installed version that is
 * - a version (`22`, `22.11.0`): matched by segment, so `22` keeps a default of 22.11.0
 *
 * Pass `{ interactive: true }` to every spawn in readGlobal / setGlobal so the version manager is on PATH outside
 * of refresh.
 */
export abstract class GlobalVersionParameter<C extends StringIndexedObject>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- StatefulParameter requires V extends C[keyof C]; the value is always a version string
  extends StatefulParameter<C, any> {
  protected constructor(protected readonly versions: VersionsParameter<C>) {
    super();
  }

  getSettings(): ParameterSetting {
    return {
      // Not 'version': plugin-core would report `current` for any default, but `current` here also depends on the
      // ranges of the versions list (see refresh), so this parameter labels its own value.
      type: 'string',
      // The versions typed into the versions list, then the ones installed, then the keywords
      suggest: async (query, parameters) => {
        const listed = parameters[this.versions.key];
        const installed = await this.versions.installedVersions(parameters as Partial<C>).catch(() => [] as string[]);
        const values = [
          ...(Array.isArray(listed) ? listed.filter((v): v is string => typeof v === 'string') : []),
          ...[...installed].reverse(),
          ...this.versions.keywords,
        ];
        const q = query.toLowerCase();
        return [...new Set(values)].filter((v) => v.toLowerCase().includes(q));
      },
    };
  }

  /** The current global version (concrete), or null if none is set. */
  protected abstract readGlobal(config: Partial<C>): Promise<null | string>;

  /** Sets the global version. Always called with a concrete version. */
  protected abstract setGlobal(version: string, config: Partial<C>): Promise<void>;

  override async refresh(desired: null | string, config: Partial<C>): Promise<null | string> {
    const current = await this.readGlobal(config);
    if (!desired || !current) {
      return current;
    }

    return (await this.fits(desired, current, config)) ? desired : current;
  }

  override async add(valueToAdd: string, plan: Plan<C>): Promise<void> {
    await this.resolveAndSet(valueToAdd, plan);
  }

  override async modify(newValue: string, _previousValue: string, plan: Plan<C>): Promise<void> {
    await this.resolveAndSet(newValue, plan);
  }

  /** The ranges of the versions list in the config (`[">=22.12"]`): the default has to be inside every one of them. */
  private ranges(config: Partial<C>): string[] {
    const list = config[this.versions.key];
    return Array.isArray(list) ? list.filter((v): v is string => typeof v === 'string' && isVersionRange(v)) : [];
  }

  private async fits(desired: string, current: string, config: Partial<C>): Promise<boolean> {
    if (this.versions.isAlias(desired)) {
      return (await this.versions.resolveKeyword(desired, config)) === current;
    }

    const insideRanges = this.ranges(config).every((range) => versionMatches(range, current));
    if (desired === 'current') {
      return insideRanges;
    }

    // Names (pypy3.10, miniconda3, jruby-9): only the tool knows what they cover, like in the versions list
    if (!isVersionRange(desired) && !isStableVersion(stripV(desired))) {
      return desired === current || this.versions.matchesNamed(desired, current, config);
    }

    return versionMatches(desired, current) && (!isVersionRange(desired) || insideRanges);
  }

  private async resolveAndSet(value: string, plan: Plan<C>): Promise<void> {
    const config = plan.desiredConfig ?? {};
    const version = await this.resolve(value, config);
    if (!version) {
      throw new Error(`Unable to resolve "${value}" to a version.`);
    }

    const previous = await this.readGlobal(config);
    if (previous && value === 'current' && previous !== version) {
      Utils.log(`Changing the default version from ${previous} to ${version}: ${this.ranges(config).join(', ')} is required.`);
    }

    await this.setGlobal(version, config);
  }

  private async resolve(value: string, config: Partial<C>): Promise<null | string> {
    if (value !== 'current' && !isVersionRange(value)) {
      return this.versions.resolveKeyword(value, config);
    }

    // The newest installed version inside the value and every range of the list (the list was applied first)
    const constraints = [value, ...this.ranges(config)];
    const installed = await this.versions.installedVersions(config);
    const fitting = newestVersion(installed, (v) => constraints.every((c) => versionMatches(c, v)));
    if (fitting) {
      return fitting;
    }

    const fallback = await this.versions.resolveKeyword(value === 'current' ? this.versions.fallbackAlias : value, config);
    return fallback && constraints.every((c) => versionMatches(c, fallback)) ? fallback : null;
  }
}
