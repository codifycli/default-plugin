import {
  CreatePlan,
  DestroyPlan,
  getPty,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  z
} from '@codifycli/plugin-core';
import { OS, ResourceCategory, StringIndexedObject } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { FileUtils } from '../../utils/file-utils.js';
import { shellArg } from '../../utils/shell-escape.js';
import { commandArg, nativeCommand } from '../../utils/windows-paths.js';
import { exampleSshConfigs } from './examples.js';

export const schema = z.object({
  keyType: z.enum(['ecdsa', 'ecdsa-sk', 'ed25519', 'ed25519-sk', 'rsa']).optional().describe('Key algorithm (ssh-keygen -t). Defaults to ed25519. Leave it out with fileName to use an existing key of any type.'),
  comment: z.string().optional().describe('Comment stored in the key, usually your email address. Changing it doesn\'t create a new key.'),
  fileName: z.string().optional().describe('File name of the private key (ssh-keygen -f). The public key gets .pub added. Defaults to id_<keyType>, e.g. id_ed25519.'),
  bits: z.number().optional().describe('Key size in bits (ssh-keygen -b). Only matters for rsa and ecdsa keys.'),
  passphrase: z.string().describe('Passphrase that protects the private key. Required: use "" for a key without a passphrase.'),
  folder: z.string().optional().describe('Directory to create the key in. Defaults to ~/.ssh.'),
})
  .describe('Generates an SSH key pair (a private and a public key) with ssh-keygen, for signing in to servers and git hosts like GitHub.');

export type SshKeyType = 'ecdsa' | 'ecdsa-sk' | 'ed25519' | 'ed25519-sk' | 'rsa';

export type SshKeyConfig = z.infer<typeof schema>;

const defaultConfig: Partial<SshKeyConfig> = {
  keyType: 'ed25519',
  passphrase: '',
}

// "<bits> <hash algorithm>:<fingerprint> <comment> (<type>)". The comment can contain spaces, or be "no comment".
const SSH_KEYGEN_FINGERPRINT_REGEX = /^(\d+) (\S+):(\S+) (.*) \((\S+)\)$/

/** Parses the output of `ssh-keygen -l -f <key>` */
export function parseSshKeygenFingerprint(output: string): { bits: number; comment: string; type: string } | null {
  const line = output.trim().split(/\r?\n/).at(-1) ?? '';
  const [, bits, , , comment, type] = line.trim().match(SSH_KEYGEN_FINGERPRINT_REGEX) ?? [];
  if (!bits || !type) {
    return null;
  }

  return { bits: Number.parseInt(bits, 10), comment: comment === 'no comment' ? '' : comment, type: type.toLowerCase() };
}

/**
 * An ssh-keygen command. On Windows it runs through nativeCommand: PowerShell 5.1 would drop the empty passphrase of
 * `-N ''` and mangle double quotes in a comment or passphrase.
 */
export function sshKeygenCommand(args: string[], windows = Utils.isWindows()): string {
  return windows ? nativeCommand('ssh-keygen', args) : ['ssh-keygen', ...args.map((arg) => shellArg(arg))].join(' ');
}

/** The arguments of ssh-keygen that creates a key */
export function createKeyArgs(config: { keyPath: string; keyType?: string; passphrase?: string; comment?: string; bits?: number }): string[] {
  const args = ['-f', config.keyPath, '-t', config.keyType ?? 'ed25519', '-N', config.passphrase ?? ''];
  if (config.comment) {
    args.push('-C', config.comment);
  }

  if (config.bits) {
    args.push('-b', String(config.bits));
  }

  return args;
}

export class SshKeyResource extends Resource<SshKeyConfig> {
  getSettings(): ResourceSettings<SshKeyConfig> {
    return {
      id: 'ssh-key',
      operatingSystems: [OS.Darwin, OS.Linux, OS.Windows],
      schema,
      parameterSettings: {
        comment: { canModify: true, primary: true },
        passphrase: { canModify: true, isSensitive: true },
        folder: { type: 'directory', default: '~/.ssh' },
        keyType: { primary: true },
      },
      transformation: {
        to(input) {
          // Without a fileName the type picks the file (id_<keyType>). With a fileName, leave keyType out so an
          // existing key of another type (ex: an rsa key) is used as is: defaulting it to ed25519 would plan to
          // delete and recreate the key. create() falls back to ed25519.
          if (!input.fileName) {
            input.keyType ??= 'ed25519';
            input.fileName = `id_${input.keyType}`;
          }

          return input;
        },
        from: (output) => output,
      },
      allowMultiple: {
        identifyingParameters: ['fileName'],
        async findAllParameters() {
          try {
            const sshPublicKeys = await fs.readdir(path.join(os.homedir(), '.ssh'));

            return sshPublicKeys.filter((p) => {
              if (!p.endsWith('.pub')) {
                return false;
              }

              // We only want public / private pairs.
              const name = p.slice(0, - 4);
              return sshPublicKeys.includes(name)
            }).map((p) => ({ fileName: p.slice(0, - 4) }))
          } catch {
            return [];
          }
        }
      },
      refreshInput: {
        requiredParameters: ['fileName'],
        defaultValues: {
          passphrase: '',
        },
      },
      registry: {
        category: ResourceCategory.SSH,
        keywords: ['ssh-keygen', 'ed25519', 'keys'],
        homepage: 'https://www.openssh.com',
        defaultConfig: defaultConfig,
        exampleConfigs: exampleSshConfigs,
      },
    }
  }

  override async refresh(parameters: Partial<SshKeyConfig>): Promise<Partial<SshKeyConfig> | null> {
    const $ = getPty();

    if (!(await FileUtils.dirExists(parameters.folder!))) {
      return null;
    }

    const keyPath = path.join(parameters.folder!, parameters.fileName!);
    if (!(await FileUtils.fileExists(keyPath))) {
      return null;
    }

    const { data, status } = await $.spawnSafe(`ssh-keygen -l -f ${commandArg(keyPath)}`);
    const fingerprint = status === SpawnStatus.SUCCESS ? parseSshKeygenFingerprint(data) : null;
    if (!fingerprint) {
      // The file exists, so report it as existing: planning a create would make ssh-keygen ask to overwrite it.
      console.error(`Unable to read the ssh key ${keyPath}: ${data}`);
      return {
        fileName: parameters.fileName,
        passphrase: parameters.passphrase,
        folder: parameters.folder!,
      };
    }

    const currentConfig: Partial<SshKeyConfig> = {
      fileName: parameters.fileName,
      passphrase: parameters.passphrase,
      folder: parameters.folder!,
    };

    if (parameters.bits) {
      currentConfig.bits = fingerprint.bits;
    }

    if (parameters.keyType) {
      currentConfig.keyType = fingerprint.type as SshKeyType;
    }

    if (parameters.comment) {
      currentConfig.comment = fingerprint.comment;
    }

    return currentConfig;
  }

  override async create(plan: CreatePlan<SshKeyConfig>): Promise<void> {
    const $ = getPty();
    const { folder, fileName, keyType, passphrase, comment, bits } = plan.desiredConfig;
    const keyPath = path.join(folder!, fileName!);

    // Never overwrite a key: ssh-keygen would wait forever for an answer to "Overwrite (y/n)?". The key can appear
    // between plan and apply, ex: gh auth login offers to generate one.
    if (await FileUtils.fileExists(keyPath)) {
      throw new Error(
        `The ssh key ${keyPath} already exists (it was created after the plan was generated). ` +
        'Codify does not overwrite ssh keys: run the plan again to manage the existing key, or delete it first.'
      );
    }

    if (!(await FileUtils.dirExists(folder!))) {
      await fs.mkdir(folder!, { recursive: true, mode: 0o700 });
    }

    await $.spawn(sshKeygenCommand(createKeyArgs({ keyPath, keyType, passphrase, comment, bits })));
  }

  override async modify(pc: ParameterChange<SshKeyConfig>, plan: ModifyPlan<SshKeyConfig>): Promise<void> {
    const $ = getPty();
    const keyPath = path.join(plan.desiredConfig.folder!, plan.desiredConfig.fileName!);
    const passphrase = plan.desiredConfig.passphrase ?? '';

    if (pc.name === 'comment') {
      await $.spawn(sshKeygenCommand(['-c', '-f', keyPath, '-P', passphrase, '-C', pc.newValue ?? '']));
      return;
    }

    // Passphrase can't be called in stateless mode because we don't know what the previous password is
    if (pc.name === 'passphrase') {
      await $.spawn(sshKeygenCommand(['-p', '-f', keyPath, '-P', pc.previousValue ?? '', '-N', pc.newValue ?? '']));
    }
  }

  override async destroy(plan: DestroyPlan<SshKeyConfig>): Promise<void> {
    const keyPath = path.join(plan.currentConfig.folder!, plan.currentConfig.fileName!);

    await fs.rm(keyPath, { force: true });
    await fs.rm(`${keyPath}.pub`, { force: true });
  }
}
