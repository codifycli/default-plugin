import { CodifyCliSender, CreatePlan, DestroyPlan, FileUtils, ModifyPlan, ParameterChange, Resource, ResourceSettings, Utils, getPty, z, PackageManager } from '@codifycli/plugin-core';
import { OS, ResourceCategory, StringIndexedObject } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { SpawnStatus } from '../../utils/codify-spawn.js';
import { shellArg } from '../../utils/shell-escape.js';
import { ensureSg, userInDockerGroup } from './docker-access.js';
import { downloadFile } from '../../utils/download.js';
import { windowsFolders } from '../../utils/windows-paths.js';
import { DOCKER_DESKTOP_WINGET_ID, dockerDesktopExe, dockerDesktopUserData, dockerDesktopWingetOptions } from './docker-windows.js';

export const schema = z.object({
  acceptLicense: z.boolean().optional().describe('Accept the Docker Desktop license during the install (macOS and Windows). Defaults to true.'),
  useCurrentUser: z.boolean().optional().describe('Install Docker Desktop for the current user, so docker works without sudo (macOS). Defaults to true.'),
  addUserToGroup: z.boolean().optional().describe('Add the current user to the docker group, so docker works without sudo (Linux). Members of the group can control the Docker daemon, which gives root access to the machine. Takes effect after you log out and back in. Defaults to true.'),
})
  .describe('Installs Docker (Docker Desktop on macOS and Windows, Docker Engine on Linux) for building and running containers.');

export type DockerConfig = z.infer<typeof schema>;

const ARM_DOWNLOAD_LINK = 'https://desktop.docker.com/mac/main/arm64/Docker.dmg'
const INTEL_DOWNLOAD_LINK = 'https://desktop.docker.com/mac/main/amd64/Docker.dmg'

const UNSUPPORTED_DISTRO = 'Unsupported Linux distribution. Docker is installed on Debian-based (Ubuntu, Debian), Red Hat-based (RHEL, CentOS, Fedora) and Arch-based (Arch, Manjaro, EndeavourOS) systems.';

/** Docker Engine, Buildx and Compose from Arch's extra repository. */
const ARCH_PACKAGES = 'docker docker-buildx docker-compose';

export class DockerResource extends Resource<DockerConfig> {
  getSettings(): ResourceSettings<DockerConfig> {
    return {
      id: 'docker',
      operatingSystems: [OS.Darwin, OS.Linux, OS.Windows],
      schema,
      parameterSettings: {
        acceptLicense: {
          type: 'boolean',
          setting: true,
          default: true,
        },
        // version: {
        //   type: 'version'
        // },
        useCurrentUser: {
          type: 'boolean',
          setting: true,
          default: true,
        },
        addUserToGroup: {
          type: 'boolean',
          default: true,
          canModify: true,
        },
      },
      registry: {
        category: ResourceCategory.CONTAINERS_VMS,
        keywords: ['containers', 'docker-desktop'],
        homepage: 'https://www.docker.com',
      },
    };
  }

  async refresh(parameters: Partial<DockerConfig>): Promise<Partial<DockerConfig> | Partial<DockerConfig>[] | null> {
    const $ = getPty();

    // Windows: Docker Desktop is installed even before its CLI folder reaches the Path of new processes
    const desktopOnWindows = Utils.isWindows() && await FileUtils.fileExists(dockerDesktopExe(windowsFolders()));
    if (!desktopOnWindows) {
      const versionResult = await $.spawnSafe('docker --version');
      if (versionResult.status === SpawnStatus.ERROR) {
        return null;
      }
    }

    const result: DockerConfig = {};

    // The docker group only matters on Linux: Docker Desktop's socket belongs to the user on macOS
    result.addUserToGroup = Utils.isLinux()
      ? await userInDockerGroup()
      : parameters.addUserToGroup ?? undefined;

    // TODO: support versioning in the future
    // const version = /Docker version (.*), build/.exec(versionResult.data)?.[1];
    // if (version && parameters.version) {
    //   result.version = version;
    // }

    return result;
  }

  /**
   * References:
   * Blog about docker changes: https://dazwallace.wordpress.com/2022/12/02/changes-to-docker-desktop-for-mac/
   * Path: https://stackoverflow.com/questions/64009138/docker-command-not-found-when-running-on-mac
   * Issue: https://github.com/docker/for-mac/issues/6504
   * @param plan
   */
  async create(plan: CreatePlan<DockerConfig>): Promise<void> {
    const $ = getPty();

    if (Utils.isMacOS()) {
      const downloadLink = await Utils.isArmArch() ? ARM_DOWNLOAD_LINK : INTEL_DOWNLOAD_LINK;

      const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-docker'))
      await FileUtils.downloadFile(downloadLink, path.join(tmpDir, 'Docker.dmg'));
      const user = Utils.getUser();

      try {
        await $.spawn('hdiutil attach Docker.dmg', { cwd: tmpDir })

        await $.spawn(`/Volumes/Docker/Docker.app/Contents/MacOS/install ${plan.desiredConfig.acceptLicense ? '--accept-license' : ''} ${plan.desiredConfig.useCurrentUser ? `--user ${shellArg(user)}` : ''}`,
          { requiresRoot: true }
        )

        // TODO: Attempt to sleep until Docker is ready
        await this.sleep(1000);
        await $.spawnSafe('hdiutil detach /Volumes/Docker', { cwd: tmpDir })
      } finally {
        await fs.rm(tmpDir, { recursive: true, force: true })
      }

      await $.spawn('xattr -r -d com.apple.quarantine /Applications/Docker.app', { requiresRoot: true });
      await FileUtils.addPathToShellRc('/Applications/Docker.app/Contents/Resources/bin', true);
    } else if (Utils.isLinux()) {
      // Detect Linux distribution
      const isDebianBased = await this.isDebianBased($);
      const isRedHatBased = await this.isRedHatBased($);

      if (isDebianBased) {
        await this.installDockerDebian($);
      } else if (isRedHatBased) {
        await this.installDockerRedHat($);
      } else if (Utils.isArchBased()) {
        await this.installDockerArch($);
      } else {
        throw new Error(UNSUPPORTED_DISTRO);
      }

      if (plan.desiredConfig.addUserToGroup) {
        await this.addUserToDockerGroup();
      }
    } else if (Utils.isWindows()) {
      // Docker Desktop for every user (Program Files): Windows asks for administrator rights. It runs containers in
      // WSL 2, which the wsl resource installs
      await Utils.installViaPkgMgr(
        DOCKER_DESKTOP_WINGET_ID,
        dockerDesktopWingetOptions(plan.desiredConfig.acceptLicense ?? true),
        PackageManager.WINGET,
      );
    } else {
      throw new Error('Unsupported operating system');
    }
  }

  async modify(pc: ParameterChange<DockerConfig>, _plan: ModifyPlan<DockerConfig>): Promise<void> {
    if (pc.name !== 'addUserToGroup' || !Utils.isLinux()) {
      return;
    }

    await (pc.newValue ? this.addUserToDockerGroup() : this.removeUserFromDockerGroup());
  }

  async destroy(_plan: DestroyPlan<DockerConfig>): Promise<void> {
    const $ = getPty();

    if (Utils.isMacOS()) {
      await $.spawnSafe('/Applications/Docker.app/Contents/MacOS/uninstall', { interactive: true, requiresRoot: true })
      await fs.rm(path.join(os.homedir(), 'Library/Group\\ Containers/group.com.docker'), { recursive: true, force: true });
      await fs.rm(path.join(os.homedir(), 'Library/Containers/com.docker.docker/Data'), { recursive: true, force: true });
      await fs.rm(path.join(os.homedir(), '.docker'), { recursive: true, force: true });
      await $.spawn('rm -rf /Applications/Docker.app')

      await FileUtils.removeLineFromShellRc('/Applications/Docker.app/Contents/Resources/bin')
    } else if (Utils.isLinux()) {
      const isDebianBased = await this.isDebianBased($);
      const isRedHatBased = await this.isRedHatBased($);

      if (await userInDockerGroup()) {
        await this.removeUserFromDockerGroup();
      }

      if (isDebianBased) {
        await this.uninstallDockerDebian($);
      } else if (isRedHatBased) {
        await this.uninstallDockerRedHat($);
      } else if (Utils.isArchBased()) {
        await this.uninstallDockerArch($);
      } else {
        throw new Error(UNSUPPORTED_DISTRO);
      }

      // Remove Docker data directories (common across all Linux distributions)
      await fs.rm(path.join(os.homedir(), '.docker'), { recursive: true, force: true });
    } else if (Utils.isWindows()) {
      await Utils.uninstallViaPkgMgr(DOCKER_DESKTOP_WINGET_ID, undefined, PackageManager.WINGET);
      for (const folder of dockerDesktopUserData(windowsFolders())) {
        await fs.rm(folder, { recursive: true, force: true });
      }
    } else {
      throw new Error('Unsupported operating system');
    }
  }

  /**
   * Docker's recommended setup on Linux (https://docs.docker.com/engine/install/linux-postinstall/). Group membership
   * is read at login, so docker-container reaches the daemon with `sg docker` until the user logs in again.
   */
  private async addUserToDockerGroup(): Promise<void> {
    const $ = getPty();
    const user = Utils.getUser();

    await $.spawn('groupadd -f docker', { requiresRoot: true });
    await $.spawn(`usermod -aG docker ${shellArg(user)}`, { requiresRoot: true });
    // docker-container uses `sg docker` until the next login, and refresh (which can't use root) relies on it too
    await ensureSg();

    Utils.log(`Added ${user} to the docker group, so docker runs without sudo. Members of this group have root access through Docker.`);
    CodifyCliSender.sendApplyNote('Log out and back in to use docker without sudo.', 'docker');
  }

  private async removeUserFromDockerGroup(): Promise<void> {
    const $ = getPty();
    const user = Utils.getUser();

    await $.spawnSafe(`gpasswd -d ${shellArg(user)} docker`, { requiresRoot: true });
    Utils.log(`Removed ${user} from the docker group.`);
  }

  async sleep(ms: number): Promise<void> {
    return new Promise(resolve => {
      setTimeout(resolve, ms);
    });
  }

  private async isDebianBased($: ReturnType<typeof getPty>): Promise<boolean> {
    const result = await $.spawnSafe('test -f /etc/debian_version');
    return result.status === SpawnStatus.SUCCESS;
  }

  private async isRedHatBased($: ReturnType<typeof getPty>): Promise<boolean> {
    const result = await $.spawnSafe('test -f /etc/redhat-release');
    return result.status === SpawnStatus.SUCCESS;
  }

  private async installDockerDebian($: ReturnType<typeof getPty>): Promise<void> {

    // Update package index
    await $.spawn('apt-get update', { requiresRoot: true });

    // Install prerequisites
    await $.spawn(
      'apt-get install -y ca-certificates curl gnupg lsb-release',
      { requiresRoot: true, env: { DEBIAN_FRONTEND: 'noninteractive', NEEDRESTART_MODE: 'a' } }
    );

    // Add Docker's official GPG key. apt reads an armored key when the file ends in .asc, so gpg isn't needed
    await downloadFile('https://download.docker.com/linux/ubuntu/gpg', '/etc/apt/keyrings/docker.asc', { requiresRoot: true });

    // Set up the repository
    const archResult = await $.spawn('dpkg --print-architecture');
    const arch = archResult.data.trim();
    // arch goes inside the bash -c '...' script below, so only allow a plain architecture name (amd64, arm64, ...)
    if (!/^[\w-]+$/.test(arch)) {
      throw new Error(`Unexpected architecture from dpkg --print-architecture: ${JSON.stringify(arch)}`);
    }

    const distro = await this.getDebianDistro($);

    await $.spawn(
      `bash -c 'echo "deb [arch=${arch} signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/${distro} $(lsb_release -cs 2>/dev/null) stable" | tee /etc/apt/sources.list.d/docker.list > /dev/null'`,
      { requiresRoot: true }
    );

    // Install Docker Engine
    await $.spawn('apt-get update', { requiresRoot: true });
    await $.spawn(
      'apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin',
      { requiresRoot: true, env: { DEBIAN_FRONTEND: 'noninteractive', NEEDRESTART_MODE: 'a' } }
    );

    // Start and enable Docker service
    await $.spawn('systemctl start docker', { requiresRoot: true });
    await $.spawn('systemctl enable docker', { requiresRoot: true });

  }

  private async installDockerRedHat($: ReturnType<typeof getPty>): Promise<void> {

    // Install prerequisites
    await $.spawn(
      'yum install -y yum-utils',
      { requiresRoot: true }
    );

    // Add Docker repository
    await $.spawn(
      'yum-config-manager --add-repo https://download.docker.com/linux/centos/docker-ce.repo',
      { requiresRoot: true }
    );

    // Install Docker Engine
    await $.spawn(
      'yum install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin',
      { requiresRoot: true }
    );

    // Start and enable Docker service
    await $.spawn('systemctl start docker', { requiresRoot: true });
    await $.spawn('systemctl enable docker', { requiresRoot: true });

  }

  /** Arch packages Docker Engine itself (extra/docker), so there is no repository to add. */
  private async installDockerArch($: ReturnType<typeof getPty>): Promise<void> {
    await Utils.installViaPkgMgr(ARCH_PACKAGES, undefined, PackageManager.PACMAN);

    await $.spawn('systemctl start docker', { requiresRoot: true });
    await $.spawn('systemctl enable docker', { requiresRoot: true });
  }

  private async uninstallDockerArch($: ReturnType<typeof getPty>): Promise<void> {
    await $.spawnSafe('systemctl stop docker', { requiresRoot: true });
    await $.spawnSafe('systemctl stop docker.socket', { requiresRoot: true });

    await Utils.uninstallViaPkgMgr(ARCH_PACKAGES, undefined, PackageManager.PACMAN);

    await $.spawnSafe('rm -rf /var/lib/docker', { requiresRoot: true });
    await $.spawnSafe('rm -rf /var/lib/containerd', { requiresRoot: true });
  }

  private async getDebianDistro($: ReturnType<typeof getPty>): Promise<string> {
    // Check if it's Ubuntu or Debian
    const result = await $.spawnSafe('lsb_release -is');
    if (result.status === SpawnStatus.SUCCESS) {
      const distro = result.data.trim().toLowerCase();
      if (distro === 'ubuntu') {
        return 'ubuntu';
      }

      if (distro === 'debian') {
        return 'debian';
      }
    }

    // Default to ubuntu if we can't determine
    return 'ubuntu';
  }

  private async uninstallDockerDebian($: ReturnType<typeof getPty>): Promise<void> {

    // Stop Docker service
    await $.spawnSafe('systemctl stop docker', { requiresRoot: true });
    await $.spawnSafe('systemctl stop docker.socket', { requiresRoot: true });

    // Remove Docker packages
    await $.spawn(
      'apt-get purge -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin',
      { requiresRoot: true }
    );

    // Remove Docker repository and GPG key
    await $.spawnSafe('rm -f /etc/apt/sources.list.d/docker.list', { requiresRoot: true });
    await $.spawnSafe('rm -f /etc/apt/keyrings/docker.asc /etc/apt/keyrings/docker.gpg', { requiresRoot: true });

    // Remove Docker data directories
    await $.spawnSafe('rm -rf /var/lib/docker', { requiresRoot: true });
    await $.spawnSafe('rm -rf /var/lib/containerd', { requiresRoot: true });

    // Clean up unused packages
    await $.spawnSafe('apt-get autoremove -y', { requiresRoot: true });

  }

  private async uninstallDockerRedHat($: ReturnType<typeof getPty>): Promise<void> {

    // Stop Docker service
    await $.spawnSafe('systemctl stop docker', { requiresRoot: true });
    await $.spawnSafe('systemctl stop docker.socket', { requiresRoot: true });

    // Remove Docker packages
    await $.spawn(
      'yum remove -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin',
      { requiresRoot: true }
    );

    // Remove Docker repository
    await $.spawnSafe('rm -f /etc/yum.repos.d/docker-ce.repo', { requiresRoot: true });

    // Remove Docker data directories
    await $.spawnSafe('rm -rf /var/lib/docker', { requiresRoot: true });
    await $.spawnSafe('rm -rf /var/lib/containerd', { requiresRoot: true });

  }

}
