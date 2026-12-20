import { CreatePlan, DestroyPlan, getPty, Resource, ResourceSettings, SpawnStatus, Utils, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory, StringIndexedObject } from '@codifycli/schemas';
import path from 'node:path';

import { FileUtils } from '../../../utils/file-utils.js';
import { shellArg } from '../../../utils/shell-escape.js';
import { commandArg } from '../../../utils/windows-paths.js';

export const schema = z.object({
  path: z.string().describe('Path to the private key to load (e.g. ~/.ssh/id_ed25519).'),
  appleUseKeychain: z.boolean().optional().describe('macOS only: save the passphrase in the Keychain (ssh-add --apple-use-keychain), so the key loads again after a restart. Only works for keys with a passphrase.'),
})
  .describe('Loads an SSH private key into the ssh-agent with ssh-add, so its passphrase is asked once. Can store the passphrase in the macOS Keychain. On Windows, starts the OpenSSH agent service, which keeps the key across restarts.');

export type SshAddConfig = z.infer<typeof schema>;

const APPLE_KEYCHAIN_REGEX = /Identity added: (.*) \((.*)\)/;

/** Windows' OpenSSH is in System32\OpenSSH, on the Path. On macOS and Linux, the system's ssh-add */
export function sshAddBinary(windows = Utils.isWindows()): string {
  return windows ? 'ssh-add' : '/usr/bin/ssh-add';
}

/** Prints the state of Windows' OpenSSH agent service (Running, Stopped), or nothing when it isn't installed */
export const WINDOWS_AGENT_STATUS = '(Get-Service -Name ssh-agent -ErrorAction SilentlyContinue).Status';

/**
 * Starts Windows' OpenSSH agent service now and at every boot. It is disabled by default, and changing a service needs
 * administrator rights.
 */
export const START_WINDOWS_AGENT = 'Set-Service -Name ssh-agent -StartupType Automatic; Start-Service -Name ssh-agent';

export class SshAddResource extends Resource<SshAddConfig> {
  getSettings(): ResourceSettings<SshAddConfig> {
    return {
      id: 'ssh-add',
      operatingSystems: [OS.Darwin, OS.Linux, OS.Windows],
      schema,
      parameterSettings: {
        path: {
          type: 'file'
        },
        appleUseKeychain: {
          type: 'boolean'
        }
      },
      allowMultiple: {
        identifyingParameters: ['path']
      },
      dependencies: ['ssh-key', 'ssh-config'],
      registry: {
        category: ResourceCategory.SSH,
        keywords: ['ssh-agent', 'keychain'],
        homepage: 'https://www.openssh.com',
      },
    }
  }

  async refresh(parameters: Partial<SshAddConfig>): Promise<Partial<SshAddConfig> | null> {
    const $ = getPty();

    const sshPath = parameters.path!;
    if (!(await FileUtils.fileExists(sshPath))) {
      return null;
    }

    const { data: keyFingerprint, status: keygenStatus } = await $.spawnSafe(`ssh-keygen -lf ${commandArg(sshPath)}`);
    if (keygenStatus === SpawnStatus.ERROR) {
      return null;
    }

    const { data: loadedSshKeys, status: sshAddStatus } = await $.spawnSafe(`${sshAddBinary()} -l`);
    if (sshAddStatus === SpawnStatus.ERROR) {
      return null;
    }

    const matchedFingerprint = loadedSshKeys
      .trim()
      .split(/\r?\n/)
      .filter(Boolean)
      .find((l) => l.trim() === keyFingerprint.trim());

    if (!matchedFingerprint) {
      return null;
    }
    
    let appleUseKeychain: boolean | undefined;
    if (parameters.appleUseKeychain) {
      appleUseKeychain = (Utils.isMacOS() && !(await this.isInsideVM())) ? (await this.isKeyLoadedInKeychain(sshPath)) : parameters.appleUseKeychain;
    }

    return {
      path: sshPath,
      appleUseKeychain,
    };
  }

  async create(plan: CreatePlan<SshAddConfig>): Promise<void> {
    const { appleUseKeychain, path } = plan.desiredConfig;
    const $ = getPty();

    if (Utils.isLinux()) {
      if ((await $.spawnSafe('ssh-agent -l')).status === SpawnStatus.ERROR) {
        await FileUtils.addToStartupFile('eval "$(ssh-agent -s)" >/dev/null');
      }

      await FileUtils.addToStartupFile(`ssh-add ${shellArg(path)} >/dev/null 2>&1`);
    }

    if (Utils.isWindows()) {
      const { data: agentStatus } = await $.spawnSafe(WINDOWS_AGENT_STATUS);
      if (!agentStatus.trim()) {
        throw new Error('The OpenSSH agent isn\'t installed. Add the OpenSSH Client in Settings > System > Optional features, then apply again.');
      }

      if (agentStatus.trim() !== 'Running') {
        Utils.log('Starting the OpenSSH agent service (ssh-agent) and setting it to start with Windows.');
        await $.spawn(START_WINDOWS_AGENT, { requiresRoot: true });
      }

      // The Windows agent keeps keys across restarts (encrypted for the user), so nothing goes in a startup file
      await $.spawn(`ssh-add ${commandArg(path)}`, { interactive: true, stdin: true });
    }

    if (Utils.isMacOS()) {
      await $.spawn(`/usr/bin/ssh-add ${appleUseKeychain && Utils.isMacOS() ? '--apple-use-keychain ' : ''}${shellArg(path)}`, {
        interactive: true,
        stdin: true
      });
    }
  }

  async destroy(plan: DestroyPlan<SshAddConfig>): Promise<void> {
    const { path } = plan.currentConfig;

    if (Utils.isLinux()) {
      await FileUtils.removeLineFromStartupFile(`ssh-add ${shellArg(path)}`);
      // Lines added by older versions, before the path was quoted
      await FileUtils.removeLineFromStartupFile('ssh-add ' + path);
    }


    const $ = getPty();
    await $.spawnSafe(`${sshAddBinary()} -d ${commandArg(path)}`, { interactive: true });
  }

  private async isKeyLoadedInKeychain(keyPath: string): Promise<boolean> {
    if (!Utils.isMacOS()) {
      return false;
    }

    const $ = getPty();
    const { data: keychainKeys, status } = await $.spawnSafe('/usr/bin/ssh-add --apple-load-keychain', { interactive: true });
    if (status === SpawnStatus.ERROR) {
      return false;
    }

    if (keychainKeys.includes('No identity found')) {
      return false;
    }

    return keychainKeys.trim()
      .split(/\n/)
      .filter(Boolean)
      .map((l) => {
        const result = l.trim().match(APPLE_KEYCHAIN_REGEX) ?? [];
        if (result.length < 3) {
          return undefined;
        }

        return { line: result[0], path: result[1], comment: result[2] };
      })
      .filter(Boolean)
      .some((result) => path.resolve(keyPath) === path.resolve(result!.path))
  }

  /**
   * Check if the script is currently executing inside a VM. Tart VM's don't work properly with apple keychain currently.
   * We're introducing a HACK to skip out on the keychain check if inside a VM.
   * @private
   */
  private async isInsideVM(): Promise<boolean> {
    const $ = getPty();
    const { data: model } = await $.spawnSafe('sysctl -n hw.model')

    return model.includes('VirtualMac');
  }

}
