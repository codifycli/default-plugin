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
import fs from 'node:fs/promises';

import { FileUtils } from '../../../utils/file-utils.js';
import { shellArg } from '../../../utils/shell-escape.js';
import { installReleaseBinary, uninstallBinary } from '../install-binary.js';
import {
  ADDON_NAME_REGEX,
  MEMORY_REGEX,
  MINIKUBE_CONFIG_KEYS,
  MinikubeSettings,
  isClusterRunning,
  linuxArch,
  minikubeConfigPath,
  minikubeDownloadUrl,
  readMinikubeSettings,
  sameMemory,
  withDockerGroup,
} from '../kubernetes-utils.js';
import { MinikubeAddonsParameter } from './addons-parameter.js';

const DRIVERS = ['docker', 'podman', 'vfkit', 'qemu2', 'kvm2', 'virtualbox', 'parallels', 'vmware', 'hyperkit'] as const;
const DOCKER_DESKTOP = '/Applications/Docker.app';

export const schema = z.object({
  driver: z.enum(DRIVERS).optional()
    .describe('What runs the cluster (minikube config set driver). "docker" runs it in a container and is the usual choice: it needs Docker (the docker resource). "vfkit" (macOS) and "kvm2" (Linux) run it in a virtual machine instead. Leave it out and minikube picks one that is installed.'),
  cpus: z.number().int().min(1).optional()
    .describe('CPUs the cluster may use (minikube config set cpus), e.g. 2. Defaults to 2.'),
  memory: z.string().regex(MEMORY_REGEX).optional()
    .describe('Memory the cluster may use (minikube config set memory): megabytes, or a number with a unit, e.g. "4g" or "8192". Defaults to about a quarter of this computer\'s memory.'),
  kubernetesVersion: z.string().regex(/^(?:v?\d+\.\d+\.\d+|stable|latest)$/).optional()
    .describe('Kubernetes version of new clusters (minikube config set kubernetes-version), e.g. "v1.36.0", or "stable" (the default) for the newest one minikube supports. Match the version your production cluster runs.'),
  start: z.boolean().optional()
    .describe('Start the cluster (minikube start), which also points kubectl at it. false stops it (minikube stop). Defaults to true.'),
  addons: z.array(z.string().regex(ADDON_NAME_REGEX).describe('An addon name, e.g. "ingress".')).optional()
    .describe('minikube addons to turn on, e.g. ["ingress", "metrics-server", "dashboard"]. They need a running cluster. Addons you turned on yourself with minikube addons enable stay on.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/kubernetes/minikube/README.md' })
  .describe('Installs minikube, which runs a single node Kubernetes cluster on your computer for development, sets its driver, CPUs, memory and Kubernetes version, starts it and turns on addons like ingress and metrics-server.');

export type MinikubeConfig = z.infer<typeof schema>;

const defaultConfig: Partial<MinikubeConfig> = {
  driver: 'docker',
  cpus: 2,
  memory: '4g',
  start: true,
  addons: [],
}

const exampleIngress: ExampleConfig = {
  title: 'Local cluster with ingress and metrics',
  description: 'Run a 4 CPU, 8 GB minikube cluster in Docker with the ingress controller and metrics-server, so kubectl top and Ingress objects work like on a real cluster.',
  configs: [{
    type: 'minikube',
    driver: 'docker',
    cpus: 4,
    memory: '8g',
    addons: ['ingress', 'metrics-server'],
  }],
}

const exampleFull: ExampleConfig = {
  title: 'Docker, kubectl and minikube',
  description: 'Install Docker and kubectl with tab completion, then start a minikube cluster pinned to the Kubernetes version production runs.',
  configs: [
    { type: 'docker' },
    { type: 'kubectl', shellCompletion: true },
    { type: 'minikube', driver: 'docker', kubernetesVersion: 'v1.36.0', addons: ['ingress'] },
  ],
}

type SettingKey = keyof MinikubeSettings;
const SETTING_KEYS: SettingKey[] = ['driver', 'cpus', 'memory', 'kubernetesVersion'];

export class MinikubeResource extends Resource<MinikubeConfig> {
  getSettings(): ResourceSettings<MinikubeConfig> {
    return {
      id: 'minikube',
      requires: { macOS: ['homebrew'] },
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      // The docker driver needs Docker installed first
      dependencies: ['docker'],
      parameterSettings: {
        driver: { canModify: true, primary: true },
        cpus: { canModify: true },
        memory: { canModify: true, isEqual: (desired, current) => sameMemory(String(desired), String(current)) },
        kubernetesVersion: { canModify: true },
        start: { type: 'boolean', canModify: true, default: true },
        addons: { stateful: new MinikubeAddonsParameter(), order: 1, primary: true },
      },
      registry: {
        category: ResourceCategory.CONTAINERS_VMS,
        keywords: ['kubernetes', 'k8s', 'kubectl', 'local-cluster', 'cluster', 'ingress', 'helm'],
        homepage: 'https://minikube.sigs.k8s.io',
        defaultConfig,
        exampleConfigs: {
          example1: exampleIngress,
          example2: exampleFull,
        },
      },
    }
  }

  override async refresh(parameters: Partial<MinikubeConfig>): Promise<Partial<MinikubeConfig> | null> {
    const $ = getPty();
    if ((await $.spawnSafe('which minikube')).status !== SpawnStatus.SUCCESS) {
      return null;
    }

    const settings = await this.readSettings();
    const result: Partial<MinikubeConfig> = {
      driver: settings.driver as MinikubeConfig['driver'],
      cpus: settings.cpus,
      memory: settings.memory,
      kubernetesVersion: settings.kubernetesVersion,
    };

    if (parameters.start !== undefined) {
      const { data } = await $.spawnSafe(await this.minikubeCommand('status -o json'));
      result.start = isClusterRunning(data);
    }

    return result;
  }

  override async create(plan: CreatePlan<MinikubeConfig>): Promise<void> {
    const config = plan.desiredConfig;
    await (Utils.isMacOS() || Utils.isArchBased()
      ? Utils.installViaPkgMgr('minikube')
      : installReleaseBinary('minikube', minikubeDownloadUrl(linuxArch())));

    for (const key of SETTING_KEYS) {
      if (config[key] !== undefined) {
        await this.setSetting(key, config[key]);
      }
    }

    if (config.start !== false) {
      await this.start(config.driver);
    }
  }

  override async modify(pc: ParameterChange<MinikubeConfig>, plan: ModifyPlan<MinikubeConfig>): Promise<void> {
    if (pc.name === 'start') {
      await (pc.newValue === false
        ? getPty().spawn(await this.minikubeCommand('stop'), { interactive: true })
        : this.start(plan.desiredConfig.driver));
      return;
    }

    if ((SETTING_KEYS as string[]).includes(pc.name)) {
      const key = pc.name as SettingKey;
      if (pc.newValue === undefined || pc.newValue === null) {
        await getPty().spawnSafe(`minikube config unset ${MINIKUBE_CONFIG_KEYS[key]}`, { interactive: true });
      } else {
        await this.setSetting(key, pc.newValue as string | number);
      }

      if (await this.clusterExists()) {
        Utils.log(`minikube's ${MINIKUBE_CONFIG_KEYS[key]} setting changed. It applies to new clusters: run minikube delete and then minikube start to rebuild yours (this deletes what runs in it).`);
      }
    }
  }

  override async destroy(_plan: DestroyPlan<MinikubeConfig>): Promise<void> {
    const $ = getPty();
    // Deletes every cluster with its containers or virtual machines, removes them from ~/.kube/config and deletes ~/.minikube
    await $.spawnSafe(await this.minikubeCommand('delete --all --purge'), { interactive: true });
    await uninstallBinary('minikube', 'minikube');
  }

  private async readSettings(): Promise<MinikubeSettings> {
    const file = minikubeConfigPath();
    return (await FileUtils.fileExists(file)) ? readMinikubeSettings(await fs.readFile(file, 'utf8')) : {};
  }

  private async setSetting(key: SettingKey, value: number | string): Promise<void> {
    await getPty().spawn(`minikube config set ${MINIKUBE_CONFIG_KEYS[key]} ${shellArg(value)}`, { interactive: true });
  }

  private async clusterExists(): Promise<boolean> {
    const { status } = await getPty().spawnSafe(await this.minikubeCommand('status -o json'), { interactive: true });
    // minikube status exits 0 when running, 2 to 7 for a stopped cluster and 85 when there is none
    if (status === SpawnStatus.SUCCESS) {
      return true;
    }

    const { data } = await getPty().spawnSafe('minikube profile list -o json', { interactive: true });
    return /"Name"\s*:\s*"minikube"/.test(data);
  }

  private async start(driver: MinikubeConfig['driver']): Promise<void> {
    if (Utils.isMacOS() && (driver === undefined || driver === 'docker')) {
      await this.ensureDockerDesktopRunning(driver === 'docker');
    }

    await getPty().spawn(await this.minikubeCommand('start'), { interactive: true });
  }

  /** Docker Desktop has to be running for the docker driver. It doesn't start on its own after it is installed. */
  private async ensureDockerDesktopRunning(required: boolean): Promise<void> {
    const $ = getPty();
    if ((await $.spawnSafe('docker info', { interactive: true })).status === SpawnStatus.SUCCESS) {
      return;
    }

    if (!(await FileUtils.dirExists(DOCKER_DESKTOP))) {
      if (required) {
        throw new Error('The docker driver needs Docker Desktop, and it isn\'t installed. Add the docker resource to your config, or pick another driver (vfkit, qemu2).');
      }

      return;
    }

    Utils.log('Opening Docker Desktop, which minikube\'s docker driver needs. Codify waits until it is running.');
    await $.spawnSafe(`open -a ${shellArg(DOCKER_DESKTOP)}`);
    for (let waited = 0; waited < 300; waited += 5) {
      if ((await $.spawnSafe('docker info', { interactive: true })).status === SpawnStatus.SUCCESS) {
        return;
      }

      await new Promise((resolve) => setTimeout(resolve, 5000));
    }

    throw new Error('Docker Desktop didn\'t start within 5 minutes. Open it, accept its terms if it asks, and apply again.');
  }

  /** minikube with its arguments, started with the docker group on Linux when the user was only just added to it */
  private async minikubeCommand(args: string): Promise<string> {
    const command = `minikube ${args}`;
    if (!Utils.isLinux()) {
      return command;
    }

    const $ = getPty();
    const current = await $.spawnSafe('id -nG');
    const user = await $.spawnSafe('id -nG "$(id -un)"');
    return withDockerGroup(command, current.data, user.data);
  }
}
