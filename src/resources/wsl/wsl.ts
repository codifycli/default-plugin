import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  getPty,
  requestReboot,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory, ResourceOs } from '@codifycli/schemas';

import { isWslInstalled, listDistros, runInDistro } from './wsl-exec.js';
import {
  ARCH_SUDOERS_FILE,
  ARCH_SUDOERS_RULE,
  DISTRO_NAME_REGEX,
  LINUX_USERNAME_REGEX,
  WslDistro,
  findDistro,
  linuxFamily,
  needsRestart,
  registryDefaultUserScript,
  setWslConfDefaultUser,
  sudoGroup,
  useraddArgs,
  wslCommand,
} from './wsl-utils.js';

export const schema = z.object({
  distribution: z.string().regex(DISTRO_NAME_REGEX).optional()
    .describe('The Linux distribution to install, by its WSL name (wsl --list --online), e.g. Ubuntu, Ubuntu-24.04, Debian, archlinux, FedoraLinux-45. Defaults to Ubuntu, the latest Ubuntu LTS.'),
  username: z.string().regex(LINUX_USERNAME_REGEX)
    .describe('Your user inside the distro, created if it doesn\'t exist and made the default user (the one `wsl` logs in as). Lowercase letters, digits, _ and -, e.g. kevin.'),
  password: z.string().min(1)
    .describe('Password of the Linux user, used for sudo inside the distro. Needed to create the user; an existing user keeps its password.'),
  setDefault: z.boolean().optional()
    .describe('Make this distro the default one, the one `wsl` opens without -d. Defaults to true.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/wsl/README.md' })
  .describe('Installs WSL (Windows Subsystem for Linux) and a Linux distribution such as Ubuntu on Windows, with your Linux user.');

export type WslConfig = z.infer<typeof schema>;

const defaultConfig: Partial<WslConfig> = {
  distribution: 'Ubuntu',
  username: '<Replace me here!>',
  password: '<Replace me here!>',
  setDefault: true,
};

const exampleUbuntu: ExampleConfig = {
  title: 'Ubuntu on WSL',
  description: 'Install WSL with the latest Ubuntu LTS and a Linux user with sudo, as the default distro.',
  configs: [{
    type: 'wsl',
    os: [ResourceOs.WINDOWS],
    distribution: 'Ubuntu',
    username: 'dev',
    password: '${{ secrets.user.WSL_PASSWORD }}',
    setDefault: true,
  }],
};

const exampleTwoDistros: ExampleConfig = {
  title: 'Ubuntu and Debian side by side',
  description: 'Keep Ubuntu 24.04 as the default distro and add Debian next to it, each with its own user.',
  configs: [
    {
      type: 'wsl',
      os: [ResourceOs.WINDOWS],
      distribution: 'Ubuntu-24.04',
      username: 'dev',
      password: '${{ secrets.user.WSL_PASSWORD }}',
    },
    {
      type: 'wsl',
      os: [ResourceOs.WINDOWS],
      distribution: 'Debian',
      username: 'dev',
      password: '${{ secrets.user.WSL_PASSWORD }}',
      setDefault: false,
    },
  ],
};

export class WslResource extends Resource<WslConfig> {
  getSettings(): ResourceSettings<WslConfig> {
    return {
      id: 'wsl',
      operatingSystems: [OS.Windows],
      schema,
      parameterSettings: {
        distribution: { default: 'Ubuntu', primary: true },
        username: { canModify: true },
        password: { isSensitive: true, setting: true },
        setDefault: { type: 'boolean', default: true, canModify: true },
      },
      allowMultiple: {
        identifyingParameters: ['distribution'],
        // WSL compares distro names without case
        matcher: (desired, current) => (desired.distribution ?? 'Ubuntu').toLowerCase() === (current.distribution ?? 'Ubuntu').toLowerCase(),
        async findAllParameters() {
          if (!(await isWslInstalled())) {
            return [];
          }

          return (await listDistros()).map(({ name }) => ({ distribution: name }));
        },
      },
      refreshInput: {
        requiredParameters: ['distribution'],
      },
      registry: {
        category: ResourceCategory.CONTAINERS_VMS,
        keywords: ['windows', 'linux', 'subsystem', 'ubuntu', 'debian', 'distro', 'virtualization'],
        homepage: 'https://learn.microsoft.com/windows/wsl/',
        defaultConfig,
        exampleConfigs: {
          example1: exampleUbuntu,
          example2: exampleTwoDistros,
        },
      },
    };
  }

  override async refresh(parameters: Partial<WslConfig>): Promise<Partial<WslConfig> | null> {
    const name = parameters.distribution ?? 'Ubuntu';
    if (!(await isWslInstalled())) {
      return null;
    }

    const distro = findDistro(await listDistros(), name);
    if (!distro) {
      return null;
    }

    await assertFullLinux(distro);

    const user = await runInDistro(distro.name, ['id', '-un']);

    return {
      distribution: parameters.distribution,
      // An unknown default user can't match any username: the plan then sets it
      username: user.exitCode === 0 ? user.output.trim() : '',
      password: parameters.password,
      // false means "leave the default distro alone", so there is nothing to compare
      setDefault: parameters.setDefault === false ? false : distro.isDefault,
    };
  }

  override async create(plan: CreatePlan<WslConfig>): Promise<void> {
    const $ = getPty();
    const config = plan.desiredConfig;
    const name = config.distribution ?? 'Ubuntu';

    if (!(await isWslInstalled())) {
      // Enables the Virtual Machine Platform and installs WSL. Needs an administrator
      const install = await $.spawnSafe(wslCommand(['--install', '--no-distribution']), { requiresRoot: true });
      const restart = needsRestart(install.exitCode, install.data);
      if (install.status === SpawnStatus.ERROR && !restart) {
        throw new Error(`Unable to install WSL (exit code ${install.exitCode}):\n${install.data}`);
      }

      // The Virtual Machine Platform feature only turns on after a restart: WSL doesn't work until then
      if (restart || !(await isWslInstalled())) {
        requestReboot(`Windows needs a restart to finish installing WSL. ${name} is installed after the restart.`);
        return;
      }
    }

    if (!findDistro(await listDistros(), name)) {
      await $.spawn(wslCommand(['--install', '-d', name, '--no-launch']), { env: { WSL_UTF8: '1' } });
    }

    let distro = findDistro(await listDistros(), name);
    if (!distro) {
      throw new Error(`${name} was installed but WSL doesn't list it. Check that the name is one of \`wsl --list --online\`.`);
    }

    if (distro.version === 1) {
      await $.spawn(wslCommand(['--set-version', distro.name, '2']));
      distro = { ...distro, version: 2 };
    }

    await assertFullLinux(distro);
    await this.ensureUser(distro.name, config.username, config.password);
    await this.setDefaultUser(distro.name, config.username);

    if (config.setDefault !== false) {
      await $.spawn(wslCommand(['--set-default', distro.name]));
    }
  }

  override async modify(pc: ParameterChange<WslConfig>, plan: ModifyPlan<WslConfig>): Promise<void> {
    const $ = getPty();
    const distro = findDistro(await listDistros(), plan.desiredConfig.distribution ?? 'Ubuntu');
    if (!distro) {
      throw new Error(`The distro ${plan.desiredConfig.distribution ?? 'Ubuntu'} isn't installed anymore.`);
    }

    if (pc.name === 'username') {
      await this.ensureUser(distro.name, plan.desiredConfig.username, plan.desiredConfig.password);
      await this.setDefaultUser(distro.name, plan.desiredConfig.username);
    }

    if (pc.name === 'setDefault' && pc.newValue) {
      await $.spawn(wslCommand(['--set-default', distro.name]));
    }
  }

  override async destroy(plan: DestroyPlan<WslConfig>): Promise<void> {
    const $ = getPty();
    const name = plan.currentConfig.distribution ?? 'Ubuntu';
    const distro = findDistro(await listDistros(), name);
    if (!distro) {
      return;
    }

    // Deletes the distro's virtual disk, with every file in it. WSL itself stays installed
    await $.spawn(wslCommand(['--unregister', distro.name]));
  }

  /** Creates the user with a home folder, bash and sudo rights, unless it exists (an existing user is left as it is) */
  private async ensureUser(distro: string, username: string, password: string | undefined): Promise<void> {
    if (username === 'root' || (await runInDistro(distro, ['id', '-u', username], { user: 'root' })).exitCode === 0) {
      return;
    }

    if (!password) {
      throw new Error(`A password is needed to create the user ${username} in ${distro} (it is used for sudo).`);
    }

    const osRelease = await runInDistro(distro, ['cat', '/etc/os-release'], { user: 'root' });
    const family = linuxFamily(osRelease.output);
    const group = sudoGroup(family);

    if (family === 'arch') {
      await this.prepareArchSudo(distro);
    }

    // Directly, not through the pty: the pty refuses any command that mentions sudo (the group's name), and this runs
    // as root inside the distro (wsl -u root), not through Codify's elevation
    const useradd = await runInDistro(distro, useraddArgs(username, group), { user: 'root' });
    if (useradd.exitCode !== 0) {
      throw new Error(`Unable to create the user ${username} in ${distro}:\n${useradd.output}`);
    }

    // Through stdin, never on a command line
    const chpasswd = await runInDistro(distro, ['chpasswd'], { input: `${username}:${password}\n`, user: 'root' });
    if (chpasswd.exitCode !== 0) {
      throw new Error(`Unable to set the password of ${username} in ${distro}:\n${chpasswd.output}`);
    }
  }

  /** The Arch image comes without sudo, and its sudoers has no rule for wheel */
  private async prepareArchSudo(distro: string): Promise<void> {
    const hasSudo = await runInDistro(distro, ['sh', '-c', 'command -v sudo'], { user: 'root' });
    if (hasSudo.exitCode !== 0) {
      Utils.log(`Installing sudo in ${distro} (pacman -Syu sudo), so ${distro}'s user can use it.`);
      // Arch doesn't support partial upgrades: never -Sy alone
      // Directly, like useradd: the pty refuses commands that mention sudo
      const install = await runInDistro(distro, ['pacman', '-Syu', '--noconfirm', '--needed', 'sudo'], { user: 'root' });
      if (install.exitCode !== 0) {
        throw new Error(`Unable to install sudo in ${distro}:\n${install.output}`);
      }
    }

    const rule = await runInDistro(distro, ['sh', '-c', `umask 0337 && mkdir -p /etc/sudoers.d && cat > ${ARCH_SUDOERS_FILE}`], {
      input: ARCH_SUDOERS_RULE,
      user: 'root',
    });
    if (rule.exitCode !== 0) {
      throw new Error(`Unable to let the wheel group use sudo in ${distro}:\n${rule.output}`);
    }

    Utils.log(`Added ${ARCH_SUDOERS_FILE} in ${distro} so the wheel group can use sudo.`);
  }

  /**
   * Makes the user the distro's default user and marks its first-launch setup as done, in the distro's WSL registry
   * key (registryDefaultUserScript). `wsl --manage --set-default-user` (WSL 2.4+) sets the user but not the setup, so
   * Ubuntu still asked for a new user on the first shell. When the key can't be found, `[user] default=` in
   * /etc/wsl.conf, read when the distro starts. The distro is stopped so its next start uses the new user.
   */
  private async setDefaultUser(distro: string, username: string): Promise<void> {
    const $ = getPty();
    const id = await runInDistro(distro, ['id', '-u', username], { user: 'root' });
    const uid = Number.parseInt(id.output.trim(), 10);
    if (id.exitCode === 0 && Number.isInteger(uid)) {
      const { data } = await $.spawn(registryDefaultUserScript(distro, uid));
      if (data.includes('ok')) {
        await $.spawn(wslCommand(['--terminate', distro]));
        return;
      }
    }

    const current = await runInDistro(distro, ['sh', '-c', 'cat /etc/wsl.conf 2>/dev/null || true'], { user: 'root' });
    const updated = setWslConfDefaultUser(current.output, username);
    const write = await runInDistro(distro, ['sh', '-c', 'cat > /etc/wsl.conf'], { input: updated, user: 'root' });
    if (write.exitCode !== 0) {
      throw new Error(`Unable to set the default user of ${distro}:\n${write.output}`);
    }

    Utils.log(`Set ${username} as the default user in ${distro}'s /etc/wsl.conf.`);
    await $.spawn(wslCommand(['--terminate', distro]));
  }
}

/**
 * Codify applies Linux resources in the distro, so it has to be a full Linux distribution under WSL 2: docker-desktop,
 * Rancher Desktop and podman machines have no bash, and WSL 1 has no systemd.
 */
async function assertFullLinux(distro: WslDistro): Promise<void> {
  if (distro.version === 1) {
    throw new Error(`${distro.name} runs under WSL 1. Convert it with \`wsl --set-version ${distro.name} 2\`: Codify needs WSL 2.`);
  }

  const bash = await runInDistro(distro.name, ['sh', '-c', 'command -v bash'], { user: 'root' });
  if (bash.exitCode !== 0) {
    throw new Error(`${distro.name} has no bash: it isn't a full Linux distribution (it may belong to Docker Desktop or another tool). Pick another distro, e.g. Ubuntu.`);
  }
}
