import { ParameterSetting, SpawnStatus, StatefulParameter, getPty } from '@codifycli/plugin-core';
import os from 'node:os';
import path from 'node:path';

import { commandArg } from '../../../utils/windows-paths.js';
import { GitConfig } from './git-resource.js';
import { gitSpawnOptions } from './git-windows.js';

/** The git config keys that make git sign every commit and tag with an SSH key. */
const SIGNING_KEYS = ['user.signingkey', 'gpg.format', 'commit.gpgsign', 'tag.gpgsign'];

export function expandHome(keyFile: string): string {
  return path.resolve(keyFile.replace(/^~(?=$|[/\\])/, os.homedir()));
}

/**
 * Signs commits and tags with an SSH key (git 2.34+). GitHub shows commits as "Verified" once the same public key is
 * uploaded as a signing key (github-cli-ssh-key with keyType "signing").
 */
export class GitSigningKeyParameter extends StatefulParameter<GitConfig, string> {
  getSettings(): ParameterSetting {
    return { type: 'directory' };
  }

  async refresh(): Promise<null | string> {
    const $ = getPty();

    const read = async (key: string) => {
      const { data, status } = await $.spawnSafe(`git config --global --get ${key}`);
      return status === SpawnStatus.ERROR ? null : data.trim();
    };

    const [format, commitSign, signingKey] = [
      await read('gpg.format'),
      await read('commit.gpgsign'),
      await read('user.signingkey'),
    ];

    // Only count it as set up when commits are actually signed with an SSH key file.
    if (format !== 'ssh' || commitSign !== 'true' || !signingKey) {
      return null;
    }

    return signingKey;
  }

  async add(keyFile: string): Promise<void> {
    await this.apply(keyFile);
  }

  async modify(newKeyFile: string): Promise<void> {
    await this.apply(newKeyFile);
  }

  async remove(): Promise<void> {
    const $ = getPty();
    for (const key of SIGNING_KEYS) {
      // --unset exits with 5 when the key isn't set, which is fine here.
      await $.spawnSafe(`git config --global --unset ${key}`, gitSpawnOptions());
    }
  }

  private async apply(keyFile: string): Promise<void> {
    const $ = getPty();
    await $.spawn('git config --global gpg.format ssh', gitSpawnOptions());
    // Single quoted: a key path is data, never shell syntax.
    await $.spawn(`git config --global user.signingkey ${commandArg(expandHome(keyFile))}`, gitSpawnOptions());
    await $.spawn('git config --global commit.gpgsign true', gitSpawnOptions());
    await $.spawn('git config --global tag.gpgsign true', gitSpawnOptions());
  }
}
