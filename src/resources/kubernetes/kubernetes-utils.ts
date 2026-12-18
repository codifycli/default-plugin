import { Shell } from '@codifycli/plugin-core';
import os from 'node:os';
import path from 'node:path';

import { shellArg } from '../../utils/shell-escape.js';

export type CompletionShell = Shell.BASH | Shell.ZSH;

/** Kubernetes and minikube name their Linux builds after Go's architectures */
export function linuxArch(arch: string = process.arch): 'amd64' | 'arm64' {
  switch (arch) {
    case 'x64': {
      return 'amd64';
    }

    case 'arm64': {
      return 'arm64';
    }

    default: {
      throw new Error(`There is no Linux build for this CPU (${arch}). Install it with your package manager instead.`);
    }
  }
}

/** The binary of the newest kubectl release, e.g. https://dl.k8s.io/release/v1.34.2/bin/linux/amd64/kubectl */
export function kubectlDownloadUrl(version: string, arch: 'amd64' | 'arm64'): string {
  return `https://dl.k8s.io/release/${version}/bin/linux/${arch}/kubectl`;
}

/** dl.k8s.io/release/stable.txt holds one line, the newest stable release with a v in front */
export function parseStableVersion(text: string): string {
  const version = text.trim();
  if (!/^v\d+\.\d+\.\d+$/.test(version)) {
    throw new Error(`Unexpected answer from https://dl.k8s.io/release/stable.txt: "${version.slice(0, 40)}"`);
  }

  return version;
}

export function minikubeDownloadUrl(arch: 'amd64' | 'arm64'): string {
  return `https://storage.googleapis.com/minikube/releases/latest/minikube-linux-${arch}`;
}

/** The .sha256 files next to the binaries hold the hash, sometimes followed by the file name */
export function parseSha256(text: string): string {
  const hash = text.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  if (!/^[\da-f]{64}$/.test(hash)) {
    throw new Error('The downloaded checksum file doesn\'t hold a SHA-256 hash.');
  }

  return hash;
}

export type InstallKind = 'homebrew' | 'pacman' | 'release' | 'other';

/**
 * Where a binary came from, from its real path (symlinks resolved), so destroy only removes what Codify installed.
 * Codify installs with Homebrew on macOS, pacman on Arch and the release binary into /usr/local/bin elsewhere.
 */
export function installKind(realPath: string, binary: string, brewFormula: string, isArch: boolean): InstallKind {
  if (realPath.includes(`/Cellar/${brewFormula}/`)) {
    return 'homebrew';
  }

  if (isArch && realPath === `/usr/bin/${binary}`) {
    return 'pacman';
  }

  if (realPath === `/usr/local/bin/${binary}`) {
    return 'release';
  }

  return 'other';
}

// Shell completion (kubectl and helm print their own completion scripts)

/** A completion line for the binary in zsh or bash, so a line written by hand is found too */
export function completionRegex(binary: string): RegExp {
  return new RegExp(String.raw`^[^\n#]*\b${binary}\s+completion\s+(?:zsh|bash)\b.*$`, 'm');
}

export const COMPLETION_REGEX = completionRegex('kubectl');

export function isCompletionShell(shell: Shell | undefined): shell is CompletionShell {
  return shell === Shell.ZSH || shell === Shell.BASH;
}

/**
 * The line kubectl's and helm's docs add to .zshrc or .bashrc. zsh's completion script calls compdef, which only
 * exists after compinit has run (Oh My Zsh runs it, a plain .zshrc often doesn't), so the zsh line loads it first when
 * it's missing.
 */
export function completionLine(shell: CompletionShell, binary = 'kubectl'): string {
  return shell === Shell.ZSH
    ? `command -v ${binary} >/dev/null 2>&1 && { (( $+functions[compdef] )) || { autoload -Uz compinit && compinit; }; source <(${binary} completion zsh); }`
    : `command -v ${binary} >/dev/null 2>&1 && source <(${binary} completion bash)`;
}

export function hasCompletion(contents: string, binary = 'kubectl'): boolean {
  return completionRegex(binary).test(contents);
}

// helm

/** The release archive of a Helm version, e.g. https://get.helm.sh/helm-v4.1.3-linux-amd64.tar.gz */
export function helmDownloadUrl(version: string, arch: 'amd64' | 'arm64'): string {
  return `https://get.helm.sh/helm-${version}-linux-${arch}.tar.gz`;
}

/** get.helm.sh/helm4-latest-version holds the newest release with a v in front (Helm's own install script reads it) */
export function parseHelmLatestVersion(text: string): string {
  const version = text.split('\n').map((line) => line.trim()).find((line) => /^v\d+\.\d+\.\d+$/.test(line));
  if (!version) {
    throw new Error(`Unexpected answer from https://get.helm.sh/helm4-latest-version: "${text.trim().slice(0, 40)}"`);
  }

  return version;
}

/** A chart repository as Codify manages it */
export interface HelmRepository {
  name: string;
  url: string;
}

/** Repository names are what charts are installed by (bitnami/nginx), so Helm allows letters, digits, - _ and . */
export const HELM_REPO_NAME_REGEX = /^[\w.-]+$/;

/** Repositories from `helm repo list -o json`: [{"name":"jetstack","url":"https://charts.jetstack.io"}] */
export function parseHelmRepositories(output: string): HelmRepository[] {
  const start = output.indexOf('[');
  const end = output.lastIndexOf(']');
  if (start === -1 || end <= start) {
    return [];
  }

  try {
    const parsed = JSON.parse(output.slice(start, end + 1));
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .filter((item) => typeof item?.name === 'string' && typeof item?.url === 'string')
      .map((item) => ({ name: item.name, url: item.url }));
  } catch {
    return [];
  }
}

/** Helm stores URLs as they were typed: a trailing slash doesn't make it another repository */
export function sameRepositoryUrl(a: string, b: string): boolean {
  return a.trim().replace(/\/+$/, '') === b.trim().replace(/\/+$/, '');
}

// minikube

export interface MinikubeSettings {
  driver?: string;
  cpus?: number;
  memory?: string;
  kubernetesVersion?: string;
}

/** $MINIKUBE_HOME/config/config.json, where minikube config set writes. MINIKUBE_HOME defaults to ~/.minikube. */
export function minikubeConfigPath(env: NodeJS.ProcessEnv = process.env, home = os.homedir()): string {
  const custom = env.MINIKUBE_HOME?.trim();
  const base = custom
    ? (custom.startsWith('~/') ? path.join(home, custom.slice(2)) : custom)
    : path.join(home, '.minikube');
  // minikube accepts MINIKUBE_HOME pointing at the .minikube folder itself or at the folder holding it
  const minikubeDir = path.basename(base) === '.minikube' ? base : path.join(base, '.minikube');
  return path.join(minikubeDir, 'config', 'config.json');
}

/** The settings Codify manages, from config.json. minikube writes numbers as numbers or strings depending on the version. */
export function readMinikubeSettings(contents: string): MinikubeSettings {
  let json: Record<string, unknown>;
  try {
    const parsed = JSON.parse(contents || '{}');
    json = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }

  const text = (value: unknown): string | undefined =>
    (typeof value === 'string' && value.trim() !== '') || typeof value === 'number' ? String(value).trim() : undefined;

  const cpus = text(json.cpus);
  return {
    driver: text(json.driver),
    cpus: cpus !== undefined && /^\d+$/.test(cpus) ? Number(cpus) : undefined,
    memory: text(json.memory),
    kubernetesVersion: text(json['kubernetes-version']),
  };
}

/** The config keys minikube config set uses for each parameter */
export const MINIKUBE_CONFIG_KEYS: Record<keyof MinikubeSettings, string> = {
  driver: 'driver',
  cpus: 'cpus',
  memory: 'memory',
  kubernetesVersion: 'kubernetes-version',
};

/** Memory as minikube takes it: a number of megabytes, or a number with a unit (4g, 4096mb) */
export const MEMORY_REGEX = /^\d+(?:[mg]b?)?$/i;

/** 4g, 4gb, 4096 and 4096mb are the same amount */
export function memoryInMegabytes(value: string): number | null {
  const match = /^(\d+)([mg])?b?$/i.exec(value.trim());
  if (!match) {
    return null;
  }

  const amount = Number(match[1]);
  return match[2]?.toLowerCase() === 'g' ? amount * 1024 : amount;
}

export function sameMemory(a: string, b: string): boolean {
  const left = memoryInMegabytes(a);
  return left !== null && left === memoryInMegabytes(b);
}

/** The addons that are on, from minikube addons list -o json: { "ingress": { "Status": "enabled", ... }, ... } */
export function parseEnabledAddons(output: string): string[] {
  const start = output.indexOf('{');
  if (start === -1) {
    return [];
  }

  let json: Record<string, { Status?: string }>;
  try {
    json = JSON.parse(output.slice(start));
  } catch {
    return [];
  }

  return Object.entries(json)
    .filter(([, value]) => value?.Status === 'enabled')
    .map(([name]) => name)
    .sort();
}

/** The host state from minikube status -o json (a list of nodes on multi node clusters) */
export function isClusterRunning(output: string): boolean {
  const start = output.search(/[[{]/);
  if (start === -1) {
    return false;
  }

  try {
    const parsed = JSON.parse(output.slice(start));
    const nodes = Array.isArray(parsed) ? parsed : [parsed];
    return nodes.length > 0 && nodes.every((node) => node?.Host === 'Running' && node?.APIServer === 'Running');
  } catch {
    return false;
  }
}

/**
 * Right after the docker resource adds the user to the docker group, the group only applies to new logins, so this
 * process can't use Docker's socket yet. sg starts the command with the group, the way a new login would.
 */
export function withDockerGroup(command: string, currentGroups: string, userGroups: string): string {
  const has = (groups: string) => groups.split(/\s+/).includes('docker');
  if (has(currentGroups) || !has(userGroups)) {
    return command;
  }

  return `sg docker -c ${shellArg(command)}`;
}

/** Addon names are lowercase words with dashes, e.g. ingress, metrics-server, nvidia-device-plugin */
export const ADDON_NAME_REGEX = /^[a-z\d][a-z\d-]*$/;
