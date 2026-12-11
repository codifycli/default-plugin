import { ParameterSetting, Plan, StatefulParameter, Utils } from '@codifycli/plugin-core';
import isEqual from 'lodash.isequal';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { SshConfig } from './ssh-config.js';

export type SshConfigOptions = Partial<{
  Host: string;
  Match: string;
  HostName: string;
  User: string;
  Port: number;
  IdentityFile: string;
  LogLevel: string;
  Compression: boolean;
  PreferredAuthentications: string;
  AddKeysToAgent: boolean;
  UseKeychain: boolean;
  IgnoreUnknown: string;
  PasswordAuthentication: boolean;
}>

const SSH_CONFIG_REGEX = /(?=\bHost\b)|(?=\bMatch\b)/
const SSH_CONFIG_OPTION_REGEX = /(\S*)\s+(.*)/

export class SshConfigHostsParameter extends StatefulParameter<SshConfig, SshConfigOptions[]> {
  getSettings(): ParameterSetting {
    return {
      type: 'array',
      itemType: 'object',
      filterInStatelessMode(desired, current) {
        return current.filter((c) => desired.some((d) => SshConfigHostsParameter.isHostObjectSame(c, d)))
      },
      transformation: {
        // UseKeychain is Apple's addition to OpenSSH: ssh on Linux stops at it ("Bad configuration option:
        // usekeychain"), so it's never written there. Leaving it out of the desired value and the state also makes
        // the plan rewrite a Linux block that still has it.
        to: (hosts: SshConfigOptions[]) =>  hosts.map((h) => Object.fromEntries(
            Object.entries(h)
              .filter(([k]) => Utils.isMacOS() || k.toLowerCase() !== 'usekeychain')
              .map(([k, v]) => [
                k,
                typeof v === 'boolean'
                  ? (v ? 'yes' : 'no') // The file takes 'yes' or 'no' instead of booleans
                  : v,
              ])
          )
        ),
        from: (hosts: SshConfigOptions[]) => hosts.map((h) => Object.fromEntries(
            Object.entries(h)
              .map(([k, v]) => [
                k,
                v === 'yes' || v === 'no'
                  ? (v === 'yes') // The file takes 'yes' or 'no' instead of booleans
                  : v,
              ])
          )
        ),
      }
    }
  }

  async refresh(): Promise<SshConfigOptions[] | null> {
    const filePath = path.resolve(os.homedir(), '.ssh', 'config');

    const sshConfigFile = await fs.readFile(filePath, 'utf8')
    const hostBlocks = this.parseHostBlocks(sshConfigFile);

    return this.parseHostObjects(hostBlocks);
  }
  
  async add(valueToAdd: SshConfigOptions[]): Promise<void> {
    const filePath = path.resolve(os.homedir(), '.ssh', 'config');

    const sshConfigFile = await fs.readFile(filePath, 'utf8');
    const hostBlocks = this.parseHostBlocks(sshConfigFile);

    for (const value of valueToAdd) {
      this.addHostBlock(hostBlocks, value);
    }

    await fs.writeFile(filePath, hostBlocks.join(''), 'utf8');
  }

  async remove(valueToRemove: SshConfigOptions[], plan: Plan<SshConfig>): Promise<void> {
    // Won't be called
  }

  async modify(newValue: SshConfigOptions[], previousValue: SshConfigOptions[], plan: Plan<SshConfig>): Promise<void> {
    const filePath = path.resolve(os.homedir(), '.ssh', 'config');

    const valuesToAdd: Array<Partial<SshConfigOptions>> = newValue.filter((v1: Partial<SshConfigOptions>) =>
      !previousValue.some((v2: Partial<SshConfigOptions>) => SshConfigHostsParameter.isHostObjectSame(v1, v2))
    );

    const valuesToRemove: Array<Partial<SshConfigOptions>> = previousValue.filter((v1: Partial<SshConfigOptions>) =>
      !newValue.some((v2: Partial<SshConfigOptions>) => SshConfigHostsParameter.isHostObjectSame(v1, v2))
    );

    valuesToRemove.push(...previousValue.filter((v1: Partial<SshConfigOptions>) =>
      newValue.some((v2: Partial<SshConfigOptions>) => SshConfigHostsParameter.isHostObjectSame(v1, v2) && !isEqual(v1, v2))
    ));

    valuesToAdd.push(...newValue.filter((v1: Partial<SshConfigOptions>) =>
      previousValue.some((v2: Partial<SshConfigOptions>) => SshConfigHostsParameter.isHostObjectSame(v1, v2) && !isEqual(v1, v2))
    ));

    const sshConfigFile = await fs.readFile(filePath, 'utf8');
    const hostBlocks = this.parseHostBlocks(sshConfigFile);

    for (const value of valuesToRemove) {
      this.removeHostBlock(hostBlocks, value);
    }

    for (const value of valuesToAdd) {
      this.addHostBlock(hostBlocks, value);
    }

    Utils.log(`Modifying .ssh/config file. Removing: ${valuesToRemove.map((v) => v.Host).join(', ')}. Adding ${valuesToAdd.map((v) => v.Host).join(', ')}.`);
    await fs.writeFile(filePath, hostBlocks.join(''), 'utf8');
  }

  static isHostObjectSame(h1: Partial<SshConfigOptions>, h2: Partial<SshConfigOptions>): boolean {
    if (h1.Host && h2.Host) {
      return h1.Host === h2.Host;
    }

    if (h1.Match && h2.Match) {
      return h1.Match === h2.Match;
    }

    return false;
  }

  private addHostBlock(hostBlocks: string[], host: Partial<SshConfigOptions>) {
    const lastBlock = hostBlocks.at(-1);

    let newLinesToAdd = 0;
    if (lastBlock) {
      newLinesToAdd = Math.max(0, 2 - this.calculateEndingNewLines(lastBlock));
    }

    const blockToAdd = this.hostObjectToString(host);
    hostBlocks.push('\n'.repeat(newLinesToAdd) + blockToAdd);
  }

  private removeHostBlock(hostBlocks: string[], host: Partial<SshConfigOptions>) {
    const index = findHostBlockIndex(hostBlocks, host);
    if (index === -1) {
      return;
    }

    hostBlocks.splice(index, 1);
  }

  private hostObjectToString(h: Partial<SshConfigOptions>): string {
    return hostObjectToString(h);
  }

  private parseHostBlocks(sshConfigFile: string): string[] {
    return sshConfigFile
      .replaceAll(/#(.*)[\n\r]/g, '') // Remove all comments
      .split(SSH_CONFIG_REGEX)
      .filter(Boolean)
  }

  private parseHostObjects(hostBlocks: string[]): Array<Partial<SshConfigOptions>> {
    return hostBlocks.map((block) => parseHostObject(block));
  }

  private calculateEndingNewLines(str: string): number {
    const previousBlockLines = str.split(/\n/)
    const previousBlockTrimmed = str.trimEnd();

    return previousBlockLines.length -  previousBlockTrimmed.split(/\n/).length;
  }

}

/**
 * A host block as written to ~/.ssh/config. IgnoreUnknown comes right after the Host (or Match) line: ssh reads the
 * options in order and IgnoreUnknown only covers the lines after it, so `UseKeychain` before it stops ssh on Linux
 * ("Bad configuration option: usekeychain").
 */
export function hostObjectToString(h: Partial<SshConfigOptions>): string {
  // Either Host or Match is guaranteed to exist
  const result = [h.Host ? `Host ${h.Host}` : `Match ${h.Match}`];

  const { Host: _host, Match: _match, IgnoreUnknown, ...options } = h;
  const entries = [['IgnoreUnknown', IgnoreUnknown] as const, ...Object.entries(options)];
  for (const [key, value] of entries) {
    if (value !== undefined && value !== null) {
      result.push(`  ${key} ${value}`);
    }
  }

  return result.join('\n');
}

/**
 * The options of one host block. An IgnoreUnknown that comes after an option it names doesn't take effect, so it's left
 * out: the plan then rewrites the block in the right order (files written by older Codify versions).
 */
export function parseHostObject(block: string): Partial<SshConfigOptions> {
  const options = block.split(/\n/)
    .filter(Boolean)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [_, option, value] = l.match(SSH_CONFIG_OPTION_REGEX) ?? [];
      if (!_ || !option || !value) {
        throw new Error(`Malformed .ssh/config file could not parse line: ${l}`)
      }

      return [option, value] as const;
    });

  const ignoreIndex = options.findIndex(([option]) => option.toLowerCase() === 'ignoreunknown');
  if (ignoreIndex !== -1) {
    const ignored = new Set(options[ignoreIndex][1].split(',').map((o) => o.trim().toLowerCase()));
    if (options.slice(0, ignoreIndex).some(([option]) => ignored.has(option.toLowerCase()))) {
      options.splice(ignoreIndex, 1);
    }
  }

  return Object.fromEntries(options) as Partial<SshConfigOptions>;
}

/** The index of the block whose Host (or Match) line is exactly the host's. Hosts like `*` are patterns, not regexes. */
export function findHostBlockIndex(hostBlocks: string[], host: Partial<SshConfigOptions>): number {
  const [keyword, value] = host.Host ? ['host', host.Host] : ['match', host.Match];
  return hostBlocks.findIndex((block) => {
    const firstLine = block.trim().split(/\n/)[0]?.trim() ?? '';
    const match = firstLine.match(/^(\S+)\s+(.*)$/);
    return match !== null && match[1].toLowerCase() === keyword && match[2].trim() === value;
  });
}

