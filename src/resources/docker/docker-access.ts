import { getPty, SpawnStatus, Utils } from '@codifycli/plugin-core';

import { DockerAccess, wrapDockerCommand } from './docker-container/docker-container-utils.js';

const DAEMON_WAIT_MS = 180_000;
const DAEMON_POLL_MS = 2000;

/** Whether `user` is listed in the docker group (from `getent group docker`: `docker:x:999:alice,bob`) */
export function isInDockerGroup(getentOutput: string, user: string): boolean {
  const members = getentOutput.trim().split(':')[3] ?? '';
  return members.split(',').map((m) => m.trim()).includes(user);
}

export async function userInDockerGroup(): Promise<boolean> {
  const $ = getPty();
  const { data, status } = await $.spawnSafe('getent group docker');
  return status === SpawnStatus.SUCCESS && isInDockerGroup(data, Utils.getUser());
}

async function hasSg(): Promise<boolean> {
  const { status } = await getPty().spawnSafe('sh -c "command -v sg"');
  return status === SpawnStatus.SUCCESS;
}

/**
 * Installs `sg`, which runs docker with the docker group before the user logs in again. Newer Ubuntu releases moved it
 * from `login` (always installed) to `util-linux-extra`, which a fresh install doesn't have. Other distributions ship
 * it with their shadow utilities.
 */
export async function ensureSg(): Promise<void> {
  if (Utils.isLinux() && Utils.isDebianBased() && !(await hasSg())) {
    await Utils.installViaPkgMgr('util-linux-extra');
  }
}

/**
 * Runs a docker command with the given access: as the user, through `sg docker` when the user was added to the docker
 * group during this login session (membership only applies to new sessions), or as root.
 */
export async function spawnDocker(command: string, access: DockerAccess) {
  const $ = getPty();
  return $.spawnSafe(wrapDockerCommand(command, access), {
    interactive: true,
    requiresRoot: access === 'root',
  });
}

async function daemonAnswers(access: DockerAccess): Promise<boolean> {
  const { status } = await spawnDocker('docker info --format "{{.ServerVersion}}"', access);
  return status === SpawnStatus.SUCCESS;
}

async function waitForDaemon(access: DockerAccess): Promise<boolean> {
  const deadline = Date.now() + DAEMON_WAIT_MS;
  while (Date.now() < deadline) {
    if (await daemonAnswers(access)) {
      return true;
    }

    await new Promise((resolve) => {
      setTimeout(resolve, DAEMON_POLL_MS);
    });
  }

  return false;
}

/**
 * How docker can be reached right now, starting Docker Desktop on macOS when it isn't running. Null when the docker
 * command isn't installed.
 *
 * On Linux, a user who isn't in the docker group (or was added during this session) can't reach the daemon's socket.
 * `canUseRoot` is false during refresh: plans can't run commands as root, so an error explains what to do instead.
 */
export async function resolveDockerAccess(options: { canUseRoot: boolean }): Promise<DockerAccess | null> {
  const $ = getPty();

  const installed = await $.spawnSafe('command -v docker', { interactive: true });
  if (installed.status !== SpawnStatus.SUCCESS) {
    return null;
  }

  if (await daemonAnswers('direct')) {
    return 'direct';
  }

  if (Utils.isMacOS()) {
    Utils.log('Starting Docker Desktop, it isn\'t running.');
    await $.spawnSafe('open -g -a Docker');
    if (await waitForDaemon('direct')) {
      return 'direct';
    }

    throw new Error('Docker Desktop didn\'t start within 3 minutes. Open Docker Desktop, wait until it says it\'s running and try again.');
  }

  // sg asks for the group's password when the user isn't a member, so only use it for members
  const inGroup = await userInDockerGroup();
  if (inGroup && options.canUseRoot) {
    await ensureSg();
  }

  if (inGroup && await daemonAnswers('group')) {
    return 'group';
  }

  if (!options.canUseRoot) {
    if (inGroup && !(await hasSg())) {
      throw new Error(`${Utils.getUser()} joined the docker group during this login session, which only takes effect at the `
        + 'next login. Log out and back in, or install `sg` so Codify can use the group right away (`sudo apt install '
        + 'util-linux-extra`).');
    }

    throw new Error(`Codify can't reach the Docker daemon as ${Utils.getUser()}. Add yourself to the docker group `
      + '(set addUserToGroup on the docker resource, or run `sudo usermod -aG docker $USER`), or check that the docker '
      + 'service is running (`systemctl status docker`).');
  }

  if (await daemonAnswers('root')) {
    return 'root';
  }

  await $.spawnSafe('systemctl start docker', { requiresRoot: true });
  if (await waitForDaemon('root')) {
    return 'root';
  }

  throw new Error('The Docker daemon isn\'t running. Check `systemctl status docker`.');
}
