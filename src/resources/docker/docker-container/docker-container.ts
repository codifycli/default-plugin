import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  SpawnStatus,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { shellArg } from '../../../utils/shell-escape.js';
import { resolveDockerAccess, spawnDocker } from '../docker-access.js';
import {
  CONTAINER_NAME_REGEX,
  ContainerInspect,
  ContainerSpec,
  DockerAccess,
  ENV_NAME_REGEX,
  ENV_VALUE_REGEX,
  IMAGE_REGEX,
  ImageInspect,
  MANAGED_LABEL,
  PORT_REGEX,
  RESTART_POLICIES,
  VOLUME_REGEX,
  buildEnvFile,
  buildRunCommand,
  configFromInspect,
  normalizeImage,
  normalizePort,
  normalizeVolume,
} from './docker-container-utils.js';

export const schema = z.object({
  containerName: z.string()
    .regex(CONTAINER_NAME_REGEX)
    .describe('Name of the container, used to find it again on the next run (e.g. dev-postgres). Letters, digits, _, . and -.'),
  image: z.string()
    .regex(IMAGE_REGEX)
    .describe('Image to run, with a tag (e.g. postgres:16, redis:7, ghcr.io/owner/app:1.2). Without a tag Docker uses latest.'),
  ports: z.array(
    z.string().regex(PORT_REGEX).describe('A port to publish: hostPort:containerPort, optionally with an address and protocol (e.g. 5432:5432, 127.0.0.1:8080:80, 53:53/udp).')
  ).optional().describe('Ports to publish from the container to your machine (docker run -p), e.g. ["5432:5432"].'),
  env: z.record(
    z.string().regex(ENV_NAME_REGEX).describe('Name of the environment variable.'),
    z.string().regex(ENV_VALUE_REGEX).describe('Value of the environment variable. No line breaks.'),
  ).optional().describe('Environment variables for the container, e.g. { "POSTGRES_PASSWORD": "${{ secrets.user.PG_PASSWORD }}" }. Values are hidden in the plan.'),
  volumes: z.array(
    z.string().regex(VOLUME_REGEX).describe('A named volume or a folder on your machine, then the path in the container and an optional mode (e.g. pgdata:/var/lib/postgresql/data, ~/projects:/work:ro).')
  ).optional().describe('Volumes and folders to mount (docker run -v). Data in them is kept when the container is recreated or removed.'),
  restart: z.enum(RESTART_POLICIES)
    .optional()
    .describe('When Docker restarts the container: no, always, unless-stopped (the default: it starts again after a reboot unless you stopped it) or on-failure.'),
  command: z.array(z.string().describe('One argument.'))
    .optional()
    .describe('Command and arguments to run instead of the image\'s default, one argument per item (e.g. ["redis-server", "--appendonly", "yes"]).'),
  network: z.string()
    .regex(CONTAINER_NAME_REGEX)
    .optional()
    .describe('Docker network to connect the container to (docker run --network). The network must already exist.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/docker/docker-container/README.md' })
  .describe('Runs a Docker container in the background (docker run) and keeps it running, e.g. a Postgres, Redis or MySQL database for local development.');

export type DockerContainerConfig = z.infer<typeof schema>;

const defaultConfig: Partial<DockerContainerConfig> = {
  containerName: '<Replace me here!>',
  image: '<Replace me here!>',
  ports: [],
  restart: 'unless-stopped',
}

const examplePostgres: ExampleConfig = {
  title: 'Postgres for local development',
  description: 'Runs Postgres 16 on port 5432 with its data in a named volume, so it survives restarts and recreating the container.',
  configs: [{
    type: 'docker-container',
    containerName: 'dev-postgres',
    image: 'postgres:16',
    ports: ['5432:5432'],
    env: {
      POSTGRES_USER: 'dev',
      POSTGRES_PASSWORD: '${{ secrets.user.PG_PASSWORD }}',
    },
    volumes: ['pgdata:/var/lib/postgresql/data'],
  }]
}

const exampleRedisAndPostgres: ExampleConfig = {
  title: 'Postgres and Redis for local development',
  description: 'Installs Docker and runs Postgres and Redis, with Redis saving to disk and both listening only on localhost.',
  configs: [
    { type: 'docker' },
    {
      type: 'docker-container',
      containerName: 'dev-postgres',
      image: 'postgres:16',
      ports: ['127.0.0.1:5432:5432'],
      env: { POSTGRES_PASSWORD: '${{ secrets.user.PG_PASSWORD }}' },
      volumes: ['pgdata:/var/lib/postgresql/data'],
    },
    {
      type: 'docker-container',
      containerName: 'dev-redis',
      image: 'redis:7',
      ports: ['127.0.0.1:6379:6379'],
      command: ['redis-server', '--appendonly', 'yes'],
      volumes: ['redisdata:/data'],
    },
  ]
}

export class DockerContainerResource extends Resource<DockerContainerConfig> {
  getSettings(): ResourceSettings<DockerContainerConfig> {
    return {
      id: 'docker-container',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      requires: ['docker'],
      dependencies: ['docker'],
      parameterSettings: {
        image: { isEqual: (desired: string, current: string) => normalizeImage(desired) === normalizeImage(current) },
        ports: { primary: true, isElementEqual: (desired: string, current: string) => normalizePort(desired) === normalizePort(current) },
        env: { primary: true },
        'env.*': { isSensitive: true },
        volumes: { primary: true, isElementEqual: (desired: string, current: string) => normalizeVolume(desired) === normalizeVolume(current) },
        restart: { default: 'unless-stopped', canModify: true },
      },
      allowMultiple: {
        identifyingParameters: ['containerName'],
        async findAllParameters() {
          const access = await resolveDockerAccess({ canUseRoot: false }).catch(() => null);
          if (!access) {
            return [];
          }

          const { data, status } = await spawnDocker(
            `docker container ls --all --filter ${shellArg(`label=${MANAGED_LABEL}=true`)} --format "{{.Names}}"`,
            access,
          );
          if (status !== SpawnStatus.SUCCESS) {
            return [];
          }

          return data.split(/\n/).map((l) => l.trim()).filter(Boolean).map((containerName) => ({ containerName }));
        },
      },
      registry: {
        category: ResourceCategory.CONTAINERS_VMS,
        keywords: ['docker-run', 'containers', 'database', 'postgres', 'redis', 'mysql', 'services'],
        defaultConfig,
        exampleConfigs: {
          example1: examplePostgres,
          example2: exampleRedisAndPostgres,
        },
      },
    }
  }

  override async refresh(parameters: Partial<DockerContainerConfig>): Promise<Partial<DockerContainerConfig> | null> {
    const access = await resolveDockerAccess({ canUseRoot: false });
    if (!access) {
      return null;
    }

    const container = await this.inspectContainer(parameters.containerName!, access);
    if (!container) {
      return null;
    }

    const image = await this.inspectImage(container.Config?.Image, access);
    return configFromInspect(container, image) as Partial<DockerContainerConfig>;
  }

  override async create(plan: CreatePlan<DockerContainerConfig>): Promise<void> {
    const access = await this.access();
    const spec = plan.desiredConfig as ContainerSpec;

    let envDir: string | undefined;
    try {
      let envFile: string | undefined;
      if (spec.env && Object.keys(spec.env).length > 0) {
        envDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-docker-'));
        envFile = path.join(envDir, 'env');
        await fs.writeFile(envFile, buildEnvFile(spec.env), { mode: 0o600 });
      }

      const { data, status } = await spawnDocker(buildRunCommand(spec, envFile), access);
      if (status !== SpawnStatus.SUCCESS) {
        throw new Error(`Unable to start the container ${spec.containerName}:\n${data}`);
      }
    } finally {
      if (envDir) {
        await fs.rm(envDir, { force: true, recursive: true });
      }
    }
  }

  override async modify(pc: ParameterChange<DockerContainerConfig>, plan: ModifyPlan<DockerContainerConfig>): Promise<void> {
    if (pc.name !== 'restart') {
      return;
    }

    const access = await this.access();
    const { data, status } = await spawnDocker(
      `docker container update --restart ${shellArg(pc.newValue ?? 'unless-stopped')} ${shellArg(plan.desiredConfig.containerName)}`,
      access,
    );
    if (status !== SpawnStatus.SUCCESS) {
      throw new Error(`Unable to change the restart policy of ${plan.desiredConfig.containerName}:\n${data}`);
    }
  }

  override async destroy(plan: DestroyPlan<DockerContainerConfig>): Promise<void> {
    const access = await this.access();

    // Without --volumes: named volumes and mounted folders keep their data
    const { data, status } = await spawnDocker(`docker container rm --force ${shellArg(plan.currentConfig.containerName)}`, access);
    if (status !== SpawnStatus.SUCCESS && !/no such container/i.test(data)) {
      throw new Error(`Unable to remove the container ${plan.currentConfig.containerName}:\n${data}`);
    }
  }

  private async access(): Promise<DockerAccess> {
    const access = await resolveDockerAccess({ canUseRoot: true });
    if (!access) {
      throw new Error('Docker isn\'t installed. Add a docker resource to the config.');
    }

    return access;
  }

  private async inspectContainer(name: string, access: DockerAccess): Promise<ContainerInspect | null> {
    const { data, status } = await spawnDocker(`docker container inspect --format "{{json .}}" ${shellArg(name)}`, access);
    if (status !== SpawnStatus.SUCCESS) {
      if (/no such (?:container|object)/i.test(data)) {
        return null;
      }

      throw new Error(`Unable to read the container ${name}:\n${data}`);
    }

    return JSON.parse(data.trim()) as ContainerInspect;
  }

  private async inspectImage(image: string | undefined, access: DockerAccess): Promise<ImageInspect | undefined> {
    if (!image) {
      return undefined;
    }

    const { data, status } = await spawnDocker(`docker image inspect --format "{{json .}}" ${shellArg(image)}`, access);
    if (status !== SpawnStatus.SUCCESS) {
      return undefined;
    }

    try {
      return JSON.parse(data.trim()) as ImageInspect;
    } catch {
      return undefined;
    }
  }
}
