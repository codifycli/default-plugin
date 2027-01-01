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
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { MachineSettings, MachineState, changedSettings, initCommand, machineFlags, parseMachineInspect } from './podman-utils.js';

export const schema = z.object({
  machine: z.boolean().optional()
    .describe('macOS only: create and start the Podman machine, the small Linux virtual machine that runs your containers on a Mac (podman machine init and podman machine start). A stopped machine is started again. false leaves machines alone. Linux runs containers without one, so this is ignored there. Defaults to true.'),
  cpus: z.number().int().min(1).optional()
    .describe('macOS only: CPUs the Podman machine may use (--cpus), e.g. 4. Changing it stops the machine, changes it and starts it again.'),
  memory: z.number().int().min(512).optional()
    .describe('macOS only: memory of the Podman machine in MiB (--memory), e.g. 4096 for 4 GB. Changing it restarts the machine.'),
  diskSize: z.number().int().min(10).optional()
    .describe('macOS only: disk size of the Podman machine in GiB (--disk-size), e.g. 100. It can only grow: a smaller size than the machine has fails the apply.'),
  rootful: z.boolean().optional()
    .describe('macOS only: run containers as root inside the Podman machine (--rootful), which some tools that expect Docker need, e.g. binding ports below 1024. Defaults to rootless.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/podman/README.md' })
  .describe('Installs Podman, the daemonless Docker alternative for building and running containers, and on macOS creates and starts the Podman machine (the Linux VM containers run in) with the CPUs, memory and disk you choose.');

export type PodmanConfig = z.infer<typeof schema>;

const MACHINE_SETTINGS = ['cpus', 'memory', 'diskSize', 'rootful'] as const;

const defaultConfig: Partial<PodmanConfig> = {
  machine: true,
}

const exampleSized: ExampleConfig = {
  title: 'Podman with a bigger machine',
  description: 'Install Podman and give its machine 4 CPUs, 8 GB of memory and a 100 GB disk, enough to build images and run a few services at once.',
  configs: [{
    type: 'podman',
    cpus: 4,
    memory: 8192,
    diskSize: 100,
  }],
}

const exampleDockerAlias: ExampleConfig = {
  title: 'Podman in place of Docker',
  description: 'Install Podman with a rootful machine and alias docker to podman, so scripts and tutorials written for Docker keep working.',
  configs: [
    { type: 'podman', rootful: true },
    { type: 'alias', alias: 'docker', value: 'podman' },
  ],
}

export class PodmanResource extends Resource<PodmanConfig> {
  getSettings(): ResourceSettings<PodmanConfig> {
    return {
      id: 'podman',
      requires: { macOS: ['homebrew'] },
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        machine: { type: 'boolean', canModify: true, default: true },
        cpus: { canModify: true, primary: true },
        memory: { canModify: true, primary: true },
        diskSize: { canModify: true },
        rootful: { type: 'boolean', canModify: true },
      },
      registry: {
        category: ResourceCategory.CONTAINERS_VMS,
        keywords: ['containers', 'docker-alternative', 'oci', 'rootless', 'podman-machine', 'images', 'compose'],
        homepage: 'https://podman.io',
        alternatives: ['docker'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleSized,
          example2: exampleDockerAlias,
        },
      },
    };
  }

  override async refresh(parameters: Partial<PodmanConfig>): Promise<Partial<PodmanConfig> | null> {
    if ((await getPty().spawnSafe('command -v podman')).status !== SpawnStatus.SUCCESS) {
      return null;
    }

    // Containers run natively on Linux: the machine settings don't apply there
    if (!Utils.isMacOS()) {
      return {
        machine: parameters.machine ?? true,
        ...Object.fromEntries(MACHINE_SETTINGS.map((key) => [key, parameters[key]])),
      };
    }

    if (parameters.machine === false) {
      return {
        machine: false,
        ...Object.fromEntries(MACHINE_SETTINGS.map((key) => [key, parameters[key]])),
      };
    }

    const state = await inspectMachine();
    if (!state) {
      return { machine: false };
    }

    return {
      machine: state.running,
      cpus: state.cpus,
      memory: state.memory,
      diskSize: state.diskSize,
      rootful: state.rootful,
    };
  }

  override async create(plan: CreatePlan<PodmanConfig>): Promise<void> {
    await Utils.installViaPkgMgr('podman');

    const config = plan.desiredConfig;
    if (Utils.isMacOS() && config.machine !== false) {
      await startMachine(config);
    }
  }

  override async modify(pc: ParameterChange<PodmanConfig>, plan: ModifyPlan<PodmanConfig>): Promise<void> {
    if (!Utils.isMacOS()) {
      return;
    }

    const config = plan.desiredConfig;
    if (pc.name === 'machine') {
      if (pc.newValue !== false) {
        await startMachine(config);
      }

      return;
    }

    if (!(MACHINE_SETTINGS as readonly string[]).includes(pc.name) || config.machine === false) {
      return;
    }

    const current = await inspectMachine();
    if (!current) {
      // Created with every setting by the change to machine
      return;
    }

    // One podman machine set for every setting that changed, so the machine restarts once
    const changed = changedSettings(config, current);
    if (Object.keys(changed).length === 0) {
      return;
    }

    if (changed.diskSize !== undefined && current.diskSize !== undefined && changed.diskSize < current.diskSize) {
      throw new Error(`The Podman machine's disk is ${current.diskSize} GiB and can't shrink to ${changed.diskSize} GiB. Raise diskSize, or remove the machine (podman machine rm, which deletes its images and containers) and apply again.`);
    }

    const $ = getPty();
    if (current.running) {
      await $.spawn('podman machine stop', { interactive: true });
    }

    await $.spawn(['podman machine set', ...machineFlags(changed)].join(' '), { interactive: true });
    await $.spawn('podman machine start', { interactive: true });
  }

  override async destroy(_plan: DestroyPlan<PodmanConfig>): Promise<void> {
    if (Utils.isMacOS() && await inspectMachine()) {
      Utils.log('Removing the Podman machine (podman machine rm) with the images, containers and volumes in it.');
      await getPty().spawnSafe('podman machine rm --force', { interactive: true });
    }

    await Utils.uninstallViaPkgMgr('podman');

    if (Utils.isLinux()) {
      Utils.log('Kept your images, containers and volumes in ~/.local/share/containers and the settings in ~/.config/containers. Run podman system reset before destroying, or delete the folders, to remove them.');
    }
  }
}

async function inspectMachine(): Promise<MachineState | null> {
  const { status, data } = await getPty().spawnSafe('podman machine inspect', { interactive: true });
  return status === SpawnStatus.SUCCESS ? parseMachineInspect(data) : null;
}

/** Creates the machine with the settings (and starts it), or starts the one that's there */
async function startMachine(config: Partial<PodmanConfig>): Promise<void> {
  const $ = getPty();
  const current = await inspectMachine();
  if (!current) {
    await $.spawn(initCommand(config as MachineSettings), { interactive: true });
    return;
  }

  if (!current.running) {
    await $.spawn('podman machine start', { interactive: true });
  }
}
