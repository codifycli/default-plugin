import { Shell } from '@codifycli/plugin-core';
import { describe, expect, it } from 'vitest';

import {
  completionLine,
  completionRegex,
  helmDownloadUrl,
  parseHelmLatestVersion,
  parseHelmRepositories,
  sameRepositoryUrl,
  hasCompletion,
  installKind,
  isClusterRunning,
  kubectlDownloadUrl,
  linuxArch,
  memoryInMegabytes,
  minikubeConfigPath,
  parseEnabledAddons,
  parseSha256,
  parseStableVersion,
  readMinikubeSettings,
  sameMemory,
  withDockerGroup,
} from './kubernetes-utils.js';

describe('kubernetes utils', () => {
  it('maps Node architectures to the release names', () => {
    expect(linuxArch('x64')).toBe('amd64');
    expect(linuxArch('arm64')).toBe('arm64');
    expect(() => linuxArch('ia32')).toThrow(/no Linux build/);
  });

  it('reads the stable kubectl version and builds its download URL', () => {
    expect(parseStableVersion('v1.34.2\n')).toBe('v1.34.2');
    expect(() => parseStableVersion('<html>')).toThrow(/Unexpected answer/);
    expect(kubectlDownloadUrl('v1.34.2', 'arm64')).toBe('https://dl.k8s.io/release/v1.34.2/bin/linux/arm64/kubectl');
  });

  it('reads checksum files with or without a file name', () => {
    const hash = 'a'.repeat(64);
    expect(parseSha256(`${hash}\n`)).toBe(hash);
    expect(parseSha256(`${hash.toUpperCase()}  minikube-linux-amd64\n`)).toBe(hash);
    expect(() => parseSha256('Not Found')).toThrow(/SHA-256/);
  });

  it('tells where a binary came from', () => {
    expect(installKind('/opt/homebrew/Cellar/kubernetes-cli/1.34.2/bin/kubectl', 'kubectl', 'kubernetes-cli', false)).toBe('homebrew');
    expect(installKind('/usr/bin/kubectl', 'kubectl', 'kubernetes-cli', true)).toBe('pacman');
    expect(installKind('/usr/bin/kubectl', 'kubectl', 'kubernetes-cli', false)).toBe('other');
    expect(installKind('/usr/local/bin/minikube', 'minikube', 'minikube', false)).toBe('release');
    // Docker Desktop links /usr/local/bin/kubectl into its app bundle
    expect(installKind('/Applications/Docker.app/Contents/Resources/bin/kubectl', 'kubectl', 'kubernetes-cli', false)).toBe('other');
    expect(installKind('/snap/kubectl/1234/kubectl', 'kubectl', 'kubernetes-cli', false)).toBe('other');
  });

  it('writes and finds the completion line', () => {
    const zsh = completionLine(Shell.ZSH);
    expect(zsh).toContain('kubectl completion zsh');
    expect(zsh).toContain('compinit');
    expect(hasCompletion(`export PATH=x\n${zsh}\n`)).toBe(true);
    expect(hasCompletion(completionLine(Shell.BASH))).toBe(true);
    expect(hasCompletion('source <(kubectl completion bash)')).toBe(true);
    expect(hasCompletion('# source <(kubectl completion zsh)')).toBe(false);
    expect(hasCompletion('alias k=kubectl')).toBe(false);
  });

  it('finds config.json under MINIKUBE_HOME', () => {
    expect(minikubeConfigPath({}, '/home/ada')).toBe('/home/ada/.minikube/config/config.json');
    expect(minikubeConfigPath({ MINIKUBE_HOME: '/data' }, '/home/ada')).toBe('/data/.minikube/config/config.json');
    expect(minikubeConfigPath({ MINIKUBE_HOME: '~/k8s/.minikube' }, '/home/ada')).toBe('/home/ada/k8s/.minikube/config/config.json');
  });

  it('reads the minikube settings whatever type they were written as', () => {
    expect(readMinikubeSettings('{"driver":"docker","cpus":"4","memory":"8g","kubernetes-version":"v1.34.0"}')).toEqual({
      driver: 'docker', cpus: 4, memory: '8g', kubernetesVersion: 'v1.34.0',
    });
    expect(readMinikubeSettings('{"cpus":2,"memory":4096}')).toMatchObject({ cpus: 2, memory: '4096' });
    expect(readMinikubeSettings('')).toEqual({ driver: undefined, cpus: undefined, memory: undefined, kubernetesVersion: undefined });
    expect(readMinikubeSettings('not json')).toEqual({});
  });

  it('compares memory amounts in any unit', () => {
    expect(memoryInMegabytes('4g')).toBe(4096);
    expect(memoryInMegabytes('4096mb')).toBe(4096);
    expect(memoryInMegabytes('2048')).toBe(2048);
    expect(memoryInMegabytes('lots')).toBeNull();
    expect(sameMemory('4g', '4096')).toBe(true);
    expect(sameMemory('4GB', '4g')).toBe(true);
    expect(sameMemory('4g', '8g')).toBe(false);
  });

  it('lists the enabled addons', () => {
    const output = '{"dashboard":{"Profile":"minikube","Status":"disabled"},"ingress":{"Profile":"minikube","Status":"enabled"},"storage-provisioner":{"Profile":"minikube","Status":"enabled"}}';
    expect(parseEnabledAddons(output)).toEqual(['ingress', 'storage-provisioner']);
    expect(parseEnabledAddons(`! A warning first\n${output}`)).toEqual(['ingress', 'storage-provisioner']);
    expect(parseEnabledAddons('Profile "minikube" not found.')).toEqual([]);
  });

  it('reads whether the cluster runs', () => {
    expect(isClusterRunning('{"Name":"minikube","Host":"Running","Kubelet":"Running","APIServer":"Running"}')).toBe(true);
    expect(isClusterRunning('{"Name":"minikube","Host":"Stopped","Kubelet":"Stopped","APIServer":"Stopped"}')).toBe(false);
    expect(isClusterRunning('[{"Host":"Running","APIServer":"Running"},{"Host":"Running","APIServer":"Running"}]')).toBe(true);
    expect(isClusterRunning('{"Name":"minikube","Host":"Nonexistent"}')).toBe(false);
    expect(isClusterRunning('* Profile "minikube" not found.')).toBe(false);
  });

  it('starts minikube with the docker group only when the user was just added to it', () => {
    expect(withDockerGroup('minikube start', 'ada sudo', 'ada sudo docker')).toBe("sg docker -c 'minikube start'");
    expect(withDockerGroup('minikube start', 'ada docker', 'ada docker')).toBe('minikube start');
    expect(withDockerGroup('minikube start', 'ada', 'ada')).toBe('minikube start');
  });

  it('writes and finds the helm completion line', () => {
    const zsh = completionLine(Shell.ZSH, 'helm');
    expect(zsh).toContain('source <(helm completion zsh)');
    expect(hasCompletion(zsh, 'helm')).toBe(true);
    expect(hasCompletion(zsh)).toBe(false);
    expect(hasCompletion(completionLine(Shell.BASH), 'helm')).toBe(false);
    expect(completionRegex('helm').test('# source <(helm completion bash)')).toBe(false);
  });

  it('builds the helm download URL and reads the newest version', () => {
    expect(helmDownloadUrl('v4.1.3', 'arm64')).toBe('https://get.helm.sh/helm-v4.1.3-linux-arm64.tar.gz');
    expect(parseHelmLatestVersion('v4.1.3\n')).toBe('v4.1.3');
    expect(() => parseHelmLatestVersion('<html>Access denied</html>')).toThrow();
  });

  it('reads helm repositories', () => {
    expect(parseHelmRepositories('[{"name":"jetstack","url":"https://charts.jetstack.io"}]\n')).toEqual([
      { name: 'jetstack', url: 'https://charts.jetstack.io' },
    ]);
    expect(parseHelmRepositories('Error: no repositories to show')).toEqual([]);
    expect(sameRepositoryUrl('https://charts.jetstack.io/', 'https://charts.jetstack.io')).toBe(true);
    expect(sameRepositoryUrl('https://charts.jetstack.io', 'https://charts.bitnami.com/bitnami')).toBe(false);
  });
});
