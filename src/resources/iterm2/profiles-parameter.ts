import { ParameterSetting, Plan, StatefulParameter, Utils } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import path from 'node:path';

import { CODIFY_PROFILES_FILE, Iterm2Profile, isProfileEqual, parseProfilesFile, profilesFile } from './iterm2-utils.js';
import type { Iterm2Config } from './iterm2.js';

/**
 * The profiles Codify manages, kept in their own Dynamic Profiles file. iTerm2 watches the folder and loads changes
 * while it runs, and never writes to the file itself, so profiles you made in Settings are untouched.
 */
export class ProfilesParameter extends StatefulParameter<Iterm2Config, Iterm2Profile[]> {
  getSettings(): ParameterSetting {
    return {
      type: 'array',
      itemType: 'object',
      isElementEqual: (desired, current) => isProfileEqual(desired as Iterm2Profile, current as Iterm2Profile),
      filterInStatelessMode: (desired, current) => (current as Iterm2Profile[])
        .filter((c) => (desired as Iterm2Profile[]).some((d) => d.name === c.name)),
    };
  }

  override async refresh(): Promise<Iterm2Profile[] | null> {
    const contents = await fs.readFile(CODIFY_PROFILES_FILE, 'utf8').catch(() => undefined);
    return contents === undefined ? null : (parseProfilesFile(contents) ?? null);
  }

  async add(valueToAdd: Iterm2Profile[]): Promise<void> {
    await this.write(valueToAdd);
  }

  async modify(newValue: Iterm2Profile[], _previousValue: Iterm2Profile[], plan: Plan<Iterm2Config>): Promise<void> {
    await this.write(plan.desiredConfig?.profiles ?? newValue);
  }

  async remove(): Promise<void> {
    await fs.rm(CODIFY_PROFILES_FILE, { force: true });
  }

  private async write(profiles: Iterm2Profile[]): Promise<void> {
    Utils.log(`Writing the iTerm2 profiles ${profiles.map((p) => p.name).join(', ')} to ${CODIFY_PROFILES_FILE}.`);
    await fs.mkdir(path.dirname(CODIFY_PROFILES_FILE), { recursive: true });
    await fs.writeFile(CODIFY_PROFILES_FILE, profilesFile(profiles), 'utf8');
  }
}
