import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  PackageManager,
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
import { installReleaseArchive, uninstallBinary } from '../install-binary.js';
import {
  HELM_REPO_NAME_REGEX,
  completionLine,
  completionRegex,
  hasCompletion,
  helmDownloadUrl,
  isCompletionShell,
  linuxArch,
  parseHelmLatestVersion,
} from '../kubernetes-utils.js';
import { HelmRepositoriesParameter } from './repositories-parameter.js';

const BREW_FORMULA = 'helm';
const LATEST_VERSION_URL = 'https://get.helm.sh/helm4-latest-version';

export const schema = z.object({
  repositories: z.array(z.object({
    name: z.string().regex(HELM_REPO_NAME_REGEX)
      .describe('The name you install charts by, e.g. "jetstack" for jetstack/cert-manager.'),
    url: z.string().regex(/^https?:\/\/\S+$/)
      .describe('The repository\'s address (http or https), e.g. "https://charts.jetstack.io".'),
  }).describe('A chart repository (helm repo add <name> <url>).'))
    .optional()
    .describe('Chart repositories to add, e.g. [{ "name": "ingress-nginx", "url": "https://kubernetes.github.io/ingress-nginx" }, { "name": "jetstack", "url": "https://charts.jetstack.io" }]. Repositories you added yourself with helm repo add stay.'),
  shellCompletion: z.boolean().optional()
    .describe('Add tab completion for helm to your shell startup file (.zshrc or .bashrc), so helm install <Tab> completes commands, releases and chart names. Defaults to true.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/kubernetes/helm/README.md' })
  .describe('Installs Helm, the package manager for Kubernetes that installs apps (charts) like ingress-nginx, cert-manager or Prometheus into a cluster, adds chart repositories and tab completion for zsh or bash.');

export type HelmConfig = z.infer<typeof schema>;

const defaultConfig: Partial<HelmConfig> = {
  repositories: [],
  shellCompletion: true,
}

const exampleRepositories: ExampleConfig = {
  title: 'Helm with common chart repositories',
  description: 'Install Helm with tab completion and add the repositories for ingress-nginx, cert-manager and the Prometheus monitoring stack.',
  configs: [{
    type: 'helm',
    shellCompletion: true,
    repositories: [
      { name: 'ingress-nginx', url: 'https://kubernetes.github.io/ingress-nginx' },
      { name: 'jetstack', url: 'https://charts.jetstack.io' },
      { name: 'prometheus-community', url: 'https://prometheus-community.github.io/helm-charts' },
    ],
  }],
}

const exampleLocalCluster: ExampleConfig = {
  title: 'Helm on a local minikube cluster',
  description: 'Install Docker, kubectl, minikube and Helm, so you can try charts on a cluster on your own computer before they reach a real one.',
  configs: [
    { type: 'docker' },
    { type: 'kubectl', shellCompletion: true },
    { type: 'minikube', driver: 'docker', addons: ['ingress'] },
    {
      type: 'helm',
      repositories: [{ name: 'prometheus-community', url: 'https://prometheus-community.github.io/helm-charts' }],
    },
  ],
}

export class HelmResource extends Resource<HelmConfig> {
  getSettings(): ResourceSettings<HelmConfig> {
    return {
      id: 'helm',
      requires: { macOS: ['homebrew'] },
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        repositories: { stateful: new HelmRepositoriesParameter(), order: 1, primary: true, destroyItems: true },
        shellCompletion: { type: 'boolean', canModify: true, default: true },
      },
      registry: {
        category: ResourceCategory.CLOUD_INFRASTRUCTURE,
        keywords: ['kubernetes', 'k8s', 'charts', 'helm-chart', 'package-manager', 'cluster', 'helm3', 'helm4'],
        homepage: 'https://helm.sh',
        defaultConfig,
        exampleConfigs: {
          example1: exampleRepositories,
          example2: exampleLocalCluster,
        },
      },
    }
  }

  override async refresh(): Promise<Partial<HelmConfig> | null> {
    const $ = getPty();
    if ((await $.spawnSafe('which helm')).status !== SpawnStatus.SUCCESS) {
      return null;
    }

    return { shellCompletion: await this.hasCompletion() };
  }

  override async create(plan: CreatePlan<HelmConfig>): Promise<void> {
    await this.install();

    if (plan.desiredConfig.shellCompletion !== false) {
      await this.addCompletion();
    }
  }

  override async modify(pc: ParameterChange<HelmConfig>, _plan: ModifyPlan<HelmConfig>): Promise<void> {
    if (pc.name === 'shellCompletion') {
      await (pc.newValue === false ? this.removeCompletion() : this.addCompletion());
    }
  }

  override async destroy(_plan: DestroyPlan<HelmConfig>): Promise<void> {
    await this.removeCompletion();
    await uninstallBinary('helm', BREW_FORMULA);
    Utils.log('Keeping Helm\'s list of chart repositories (helm env HELM_REPOSITORY_CONFIG) and the apps Helm installed in your clusters. Run helm uninstall <release> before removing Helm to take an app out of a cluster.');
  }

  private async install(): Promise<void> {
    if (Utils.isMacOS()) {
      await Utils.installViaPkgMgr(BREW_FORMULA, undefined, PackageManager.BREW);
      return;
    }

    if (Utils.isArchBased()) {
      await Utils.installViaPkgMgr('helm');
      return;
    }

    // Debian and Ubuntu have no helm package, and Helm's own apt repository needs a fingerprint check by hand. Codify
    // installs the release archive the way Helm's install script (get-helm-4) does, without needing curl or openssl.
    const response = await fetch(LATEST_VERSION_URL);
    if (!response.ok) {
      throw new Error(`Unable to look up the newest Helm release at ${LATEST_VERSION_URL} (HTTP ${response.status}).`);
    }

    const version = parseHelmLatestVersion(await response.text());
    const arch = linuxArch();
    await installReleaseArchive('helm', helmDownloadUrl(version, arch), `linux-${arch}/helm`);
  }

  private async hasCompletion(): Promise<boolean> {
    for (const file of Utils.getShellRcFiles()) {
      if ((await FileUtils.fileExists(file)) && hasCompletion(await fs.readFile(file, 'utf8'), 'helm')) {
        return true;
      }
    }

    return false;
  }

  private async addCompletion(): Promise<void> {
    if (await this.hasCompletion()) {
      return;
    }

    const shell = Utils.getShell();
    if (!isCompletionShell(shell)) {
      Utils.log(`Skipping helm's tab completion: Codify adds it to zsh and bash, and your shell is ${shell ?? 'unknown'}. helm completion --help shows how to add it to yours.`);
      return;
    }

    await FileUtils.addToStartupFile(completionLine(shell, 'helm'));
  }

  private async removeCompletion(): Promise<void> {
    for (const file of Utils.getShellRcFiles()) {
      if ((await FileUtils.fileExists(file)) && hasCompletion(await fs.readFile(file, 'utf8'), 'helm')) {
        await FileUtils.removeLineFromFile(file, completionRegex('helm'));
      }
    }
  }
}
