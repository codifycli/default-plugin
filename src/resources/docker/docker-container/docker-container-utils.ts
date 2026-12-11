/**
 * Pure helpers for the docker-container resource: reading `docker inspect` output, comparing values the way Docker
 * stores them and building the `docker run` command. No system calls, so they are unit tested.
 */
import os from 'node:os';

import { shellArg, shellArgs } from '../../../utils/shell-escape.js';

/** Label put on every container Codify creates, so import only finds those */
export const MANAGED_LABEL = 'codify.managed';

export const RESTART_POLICIES = ['no', 'always', 'unless-stopped', 'on-failure'] as const;
export type RestartPolicy = typeof RESTART_POLICIES[number];

export interface ContainerSpec {
  command?: string[];
  containerName: string;
  env?: Record<string, string>;
  image: string;
  network?: string;
  ports?: string[];
  restart?: RestartPolicy;
  volumes?: string[];
}

/** The subset of `docker container inspect` used here */
export interface ContainerInspect {
  Config?: {
    Cmd?: null | string[];
    Env?: null | string[];
    Image?: string;
  };
  HostConfig?: {
    Binds?: null | string[];
    NetworkMode?: string;
    PortBindings?: null | Record<string, Array<{ HostIp?: string; HostPort?: string }> | null>;
    RestartPolicy?: { Name?: string };
  };
  Name?: string;
}

/** The subset of `docker image inspect` used here */
export interface ImageInspect {
  Config?: {
    Cmd?: null | string[];
    Env?: null | string[];
  };
}

/** How the docker command is reached: as the user, through `sg docker` (group added this session) or as root */
export type DockerAccess = 'direct' | 'group' | 'root';

/** Wraps a docker command for the given access. `root` is handled by the caller with `requiresRoot`. */
export function wrapDockerCommand(command: string, access: DockerAccess): string {
  return access === 'group' ? `sg docker -c ${shellArg(command)}` : command;
}

// Container names: Docker's own rule ([a-zA-Z0-9][a-zA-Z0-9_.-]+)
export const CONTAINER_NAME_REGEX = /^[\dA-Za-z][\w.-]+$/;

// Image references: registry/name:tag@digest. No spaces or shell syntax.
export const IMAGE_REGEX = /^[\w.\-/:@]+$/;

// [ip:][hostPort:]containerPort[/protocol]. IPv6 addresses go in brackets.
export const PORT_REGEX = /^(?:(?:\d{1,3}(?:\.\d{1,3}){3}|\[[\d:A-Fa-f]+\]):)?(?:\d{1,5}:)?\d{1,5}(?:\/(?:tcp|udp|sctp))?$/;

// Environment variable names
export const ENV_NAME_REGEX = /^[A-Z_a-z]\w*$/;

// Values are written one per line to an env file, so no line breaks
export const ENV_VALUE_REGEX = /^[^\n\r]*$/;

// name:/path, /abs/path:/path or ~/path:/path, with an optional :ro / :rw / ... suffix
export const VOLUME_REGEX = /^(?:[\dA-Za-z][\w.-]*|[/~][^:]*):\/[^:]*(?::[a-z,]+)?$/;

/** `postgres` → `postgres:latest`, `docker.io/library/postgres:16` → `postgres:16` */
export function normalizeImage(image: string): string {
  let result = image.trim();
  result = result.replace(/^(?:docker\.io|index\.docker\.io|registry-1\.docker\.io)\//, '');
  result = result.replace(/^library\//, '');

  const lastSegment = result.slice(result.lastIndexOf('/') + 1);
  if (!lastSegment.includes(':') && !lastSegment.includes('@')) {
    result += ':latest';
  }

  return result;
}

interface ParsedPort {
  container: string;
  host: string;
  ip: string;
  protocol: string;
}

function parsePort(port: string): ParsedPort {
  const [mapping, protocol = 'tcp'] = port.trim().split('/');

  let ip = '';
  let rest = mapping;
  const bracket = /^(\[[^\]]+]):(.*)$/.exec(mapping);
  if (bracket) {
    ip = bracket[1];
    rest = bracket[2];
  }

  const parts = rest.split(':');
  if (parts.length === 3) {
    ip = parts[0];
    return { container: parts[2], host: parts[1], ip, protocol };
  }

  if (parts.length === 2) {
    return { container: parts[1], host: parts[0], ip, protocol };
  }

  return { container: parts[0], host: '', ip, protocol };
}

function formatPort({ container, host, ip, protocol }: ParsedPort): string {
  const address = ip === '0.0.0.0' || ip === '::' || ip === '[::]' ? '' : ip;
  const mapping = [address, host, container].filter(Boolean).join(':');
  return protocol === 'tcp' ? mapping : `${mapping}/${protocol}`;
}

/** `0.0.0.0:5432:5432/tcp` → `5432:5432`, `53:53/udp` stays */
export function normalizePort(port: string): string {
  return formatPort(parsePort(port));
}

/** The `-p` values of a container, from HostConfig.PortBindings */
export function portsFromBindings(bindings: NonNullable<ContainerInspect['HostConfig']>['PortBindings']): string[] {
  if (!bindings) {
    return [];
  }

  const result: string[] = [];
  for (const [key, hostBindings] of Object.entries(bindings)) {
    const [container, protocol = 'tcp'] = key.split('/');
    if (!hostBindings || hostBindings.length === 0) {
      result.push(formatPort({ container, host: '', ip: '', protocol }));
      continue;
    }

    for (const binding of hostBindings) {
      result.push(formatPort({ container, host: binding.HostPort ?? '', ip: binding.HostIp ?? '', protocol }));
    }
  }

  return [...new Set(result)];
}

/** Expands `~` in the host part of a volume and drops the default `:rw` mode */
export function normalizeVolume(volume: string, home = os.homedir()): string {
  let result = volume.trim().replace(/:rw$/, '');
  if (result === '~' || result.startsWith('~/') || result.startsWith('~:')) {
    result = home + result.slice(1);
  }

  return result;
}

/** Writes host paths in the home directory with `~` (for imports) */
export function tildifyVolume(volume: string, home = os.homedir()): string {
  if (home && (volume.startsWith(home + '/') || volume.startsWith(home + ':'))) {
    return '~' + volume.slice(home.length);
  }

  return volume;
}

/** `["A=1", "B=x=y"]` → `{ A: '1', B: 'x=y' }` */
export function envListToRecord(env: null | string[] | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  for (const entry of env ?? []) {
    const index = entry.indexOf('=');
    if (index === -1) {
      result[entry] = '';
    } else {
      result[entry.slice(0, index)] = entry.slice(index + 1);
    }
  }

  return result;
}

/** Contents of an `--env-file`: one KEY=value per line, read literally by Docker (no quoting) */
export function buildEnvFile(env: Record<string, string>): string {
  return Object.entries(env)
    .map(([key, value]) => {
      if (!ENV_NAME_REGEX.test(key) || !ENV_VALUE_REGEX.test(value)) {
        throw new Error(`Invalid environment variable ${JSON.stringify(key)}: names are letters, digits and _, values can't contain line breaks.`);
      }

      return `${key}=${value}`;
    })
    .join('\n') + '\n';
}

/**
 * The resource's config from `docker container inspect` (and `docker image inspect` of its image, to leave out the
 * env and command the image sets itself).
 */
export function configFromInspect(container: ContainerInspect, image?: ImageInspect, home = os.homedir()): ContainerSpec {
  const result: ContainerSpec = {
    containerName: (container.Name ?? '').replace(/^\//, ''),
    image: container.Config?.Image ?? '',
  };

  const ports = portsFromBindings(container.HostConfig?.PortBindings);
  if (ports.length > 0) {
    result.ports = ports;
  }

  const imageEnv = envListToRecord(image?.Config?.Env);
  const env = Object.fromEntries(
    Object.entries(envListToRecord(container.Config?.Env)).filter(([key, value]) => imageEnv[key] !== value)
  );
  if (Object.keys(env).length > 0) {
    result.env = env;
  }

  const volumes = (container.HostConfig?.Binds ?? []).map((v) => tildifyVolume(v.replace(/:rw$/, ''), home));
  if (volumes.length > 0) {
    result.volumes = volumes;
  }

  const restart = container.HostConfig?.RestartPolicy?.Name;
  result.restart = (RESTART_POLICIES as readonly string[]).includes(restart ?? '') ? restart as RestartPolicy : 'no';

  const network = container.HostConfig?.NetworkMode;
  if (network && network !== 'default' && network !== 'bridge') {
    result.network = network;
  }

  const command = container.Config?.Cmd ?? [];
  const imageCommand = image?.Config?.Cmd ?? [];
  if (command.length > 0 && JSON.stringify(command) !== JSON.stringify(imageCommand)) {
    result.command = command;
  }

  return result;
}

/** `docker run` for a spec. The env goes in an env file so secret values never appear in the command line. */
export function buildRunCommand(spec: ContainerSpec, envFile?: string, home = os.homedir()): string {
  const args: string[] = [
    'docker', 'run', '--detach',
    '--name', shellArg(spec.containerName),
    '--label', shellArg(`${MANAGED_LABEL}=true`),
    '--restart', shellArg(spec.restart ?? 'unless-stopped'),
  ];

  for (const port of spec.ports ?? []) {
    args.push('--publish', shellArg(port));
  }

  for (const volume of spec.volumes ?? []) {
    args.push('--volume', shellArg(normalizeVolume(volume, home)));
  }

  if (envFile) {
    args.push('--env-file', shellArg(envFile));
  }

  if (spec.network) {
    args.push('--network', shellArg(spec.network));
  }

  args.push(shellArg(spec.image));

  if (spec.command && spec.command.length > 0) {
    args.push(shellArgs(spec.command));
  }

  return args.join(' ');
}
