import {
  ExampleConfig,
  getPty,
  Resource,
  ResourceSettings,
  z, Utils } from '@codifycli/plugin-core';
import { OS, ResourceCategory, StringIndexedObject } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { FileUtils } from '../../../utils/file-utils.js';
import { SshConfigHostsParameter } from './ssh-config-hosts-parameter.js';
import { SshKeyConfig } from '../ssh-key.js';
import { exampleSshConfigs } from '../examples.js';

export const schema = z.object({
  hosts: z.array(z.looseObject({
    Host: z.string().optional().describe('Hosts the block applies to: the name you pass to ssh, or a pattern with * and ?. Several are separated by spaces, and ! excludes a pattern.'),
    Match: z.string().optional().describe('Applies the block only when its conditions match (e.g. host, user or exec). Use instead of Host for conditional settings.'),
    AddKeysToAgent: z.boolean().optional().describe('Add keys to the running ssh-agent the first time they\'re used.'),
    User: z.string().optional().describe('User name to log in as on this host.'),
    UseKeychain: z.boolean().optional().describe('macOS only: store key passphrases in the Keychain.'),
    IgnoreUnknown: z.string().optional().describe('Options ssh should skip if it doesn\'t know them, such as UseKeychain on Linux.'),
    Port: z.number().optional().describe('Port to connect to. Defaults to 22.'),
    IdentityFile: z.string().optional().describe('Private key to sign in with on this host (e.g. ~/.ssh/id_ed25519).'),
    LogLevel: z.string().optional().describe('How much ssh logs: QUIET, FATAL, ERROR, INFO (default), VERBOSE or DEBUG.'),
    Compression: z.boolean().optional().describe('Compress the connection. Defaults to no.'),
    PreferredAuthentications: z.string().optional().describe('Order in which to try sign-in methods (e.g. publickey,password).'),
    PasswordAuthentication: z.boolean().optional().describe('Allow signing in with a password.'),
  }).describe('The individual host blocks inside of the ~/.ssh/config file')).describe('Host blocks in ~/.ssh/config. The ssh_config manual (https://man.openbsd.org/ssh_config) describes every option.'),
})
  .describe('Manages the Host blocks in your SSH config file (~/.ssh/config): which user, key, port and options ssh uses for each host.');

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

export type SshConfig = z.infer<typeof schema>;

const defaultConfig: Partial<SshConfig> = {
  hosts: [{
    Host: "*",
    IgnoreUnknown: "UseKeychain",
    AddKeysToAgent: true,
    UseKeychain: true,
    IdentityFile: "<Replace me here!>"
  }]
}

const exampleConfig: ExampleConfig = {
  title: 'Example ssh config',
  configs: [{
    type: 'ssh-config',
    hosts: [{
      Host: "*",
      IgnoreUnknown: "UseKeychain",
      AddKeysToAgent: true,
      UseKeychain: true,
      IdentityFile: "~/.ssh/id_ed25519"
    }]
  }]
}

export class SshConfigFileResource extends Resource<SshConfig> {
  getSettings(): ResourceSettings<SshConfig> {
    return {
      id: 'ssh-config',
      operatingSystems: [OS.Darwin, OS.Linux, OS.Windows],
      schema,
      isSensitive: true,
      parameterSettings: {
        hosts: { stateful: new SshConfigHostsParameter() }
      },
      dependencies: ['ssh-key'],
      refreshInput: {
        keys: ['hosts'],
        defaultValues: { hosts: [] },
        requiredParameters: [],
      },
      registry: {
        category: ResourceCategory.SSH,
        keywords: ['hosts', 'ssh-config-file'],
        homepage: 'https://man.openbsd.org/ssh_config.5',
        defaultConfig,
        exampleConfigs: {
          example1: exampleConfig,
          ...exampleSshConfigs
        },
      },
    }
  }

  async refresh(): Promise<Partial<SshConfig> | null> {
    const filePath = path.resolve(os.homedir(), '.ssh', 'config');

    if (!(await FileUtils.fileExists(filePath))) {
      return null;
    }

    return {};
  }

  async create(): Promise<void> {
    const folderPath = path.resolve(os.homedir(), '.ssh')
    const filePath = path.resolve(folderPath, 'config');

    if (!(await FileUtils.dirExists(folderPath))) {
      await fs.mkdir(path.join(os.homedir(), '.ssh'));
      await fs.chmod(path.join(os.homedir(), '.ssh'), 0o700);
    }

    if (!(await FileUtils.fileExists(filePath))) {
      await fs.writeFile(path.join(os.homedir(), '.ssh', 'config'), '');
      await fs.chmod(path.join(os.homedir(), '.ssh', 'config'), 0o600);
    }
  }

  async destroy(): Promise<void> {
    const filePath = path.resolve(os.homedir(), '.ssh', 'config');
    const deletedFilePath = path.resolve(os.homedir(), '.ssh', 'config_deleted_by_codify');

    Utils.log('Destroyed ssh config: $HOME/.ssh/config was by renaming it to config_deleted_by_codify')
    await fs.rename(filePath, deletedFilePath);
  }
}
