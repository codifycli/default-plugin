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
import { shellArg } from '../../../utils/shell-escape.js';
import { suggestLines } from '../../../utils/suggest-lines.js';
import { findInstall, installReleaseBinary, uninstallBinary } from '../install-binary.js';
import {
  COMPLETION_REGEX,
  completionLine,
  hasCompletion,
  isCompletionShell,
  kubectlDownloadUrl,
  linuxArch,
  parseStableVersion,
} from '../kubernetes-utils.js';

const BREW_FORMULA = 'kubernetes-cli';
const STABLE_URL = 'https://dl.k8s.io/release/stable.txt';

export const schema = z.object({
  shellCompletion: z.boolean().optional()
    .describe('Add tab completion for kubectl to your shell startup file (.zshrc or .bashrc), so kubectl get po<Tab> completes resource types, pod names and namespaces. Defaults to true.'),
  context: z.string().optional()
    .describe('The cluster kubectl talks to by default (kubectl config use-context), e.g. "minikube", "kind-dev" or the name aws eks update-kubeconfig gave an EKS cluster. The context has to be in ~/.kube/config already. Leave it out to keep whatever is selected.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/kubernetes/kubectl/README.md' })
  .describe('Installs kubectl, the Kubernetes command line tool for deploying apps and inspecting clusters, adds tab completion to zsh or bash and can switch the current cluster context.');

export type KubectlConfig = z.infer<typeof schema>;

const defaultConfig: Partial<KubectlConfig> = {
  shellCompletion: true,
}

const exampleContext: ExampleConfig = {
  title: 'kubectl pointed at your EKS cluster',
  description: 'Install kubectl with tab completion and make your company\'s EKS cluster the one it talks to by default.',
  configs: [{
    type: 'kubectl',
    shellCompletion: true,
    context: 'arn:aws:eks:us-east-1:123456789012:cluster/production',
  }],
}

const exampleMinikube: ExampleConfig = {
  title: 'kubectl with a local minikube cluster',
  description: 'Install Docker, kubectl and minikube, start a local cluster with the ingress addon and point kubectl at it.',
  configs: [
    { type: 'docker' },
    { type: 'kubectl', shellCompletion: true },
    { type: 'minikube', driver: 'docker', addons: ['ingress'] },
  ],
}

export class KubectlResource extends Resource<KubectlConfig> {
  getSettings(): ResourceSettings<KubectlConfig> {
    return {
      id: 'kubectl',
      requires: { macOS: ['homebrew'] },
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        shellCompletion: { type: 'boolean', canModify: true, default: true },
        context: {
          canModify: true,
          primary: true,
          suggest: (query) => suggestLines('kubectl config get-contexts -o name', query),
        },
      },
      registry: {
        category: ResourceCategory.CLOUD_INFRASTRUCTURE,
        keywords: ['kubernetes', 'k8s', 'kubeconfig', 'kube', 'cluster', 'eks', 'gke', 'aks'],
        homepage: 'https://kubernetes.io/docs/reference/kubectl/',
        defaultConfig,
        exampleConfigs: {
          example1: exampleContext,
          example2: exampleMinikube,
        },
      },
    }
  }

  override async refresh(parameters: Partial<KubectlConfig>): Promise<Partial<KubectlConfig> | null> {
    const $ = getPty();
    if ((await $.spawnSafe('which kubectl')).status !== SpawnStatus.SUCCESS) {
      return null;
    }

    const result: Partial<KubectlConfig> = { shellCompletion: await this.hasCompletion() };
    if (parameters.context !== undefined) {
      const { status, data } = await $.spawnSafe('kubectl config current-context');
      // No kubeconfig or no context selected yet
      result.context = status === SpawnStatus.SUCCESS ? data.trim().split('\n').at(-1)?.trim() : undefined;
    }

    return result;
  }

  override async create(plan: CreatePlan<KubectlConfig>): Promise<void> {
    await this.install();

    if (plan.desiredConfig.shellCompletion !== false) {
      await this.addCompletion();
    }

    if (plan.desiredConfig.context) {
      await this.useContext(plan.desiredConfig.context);
    }
  }

  override async modify(pc: ParameterChange<KubectlConfig>, _plan: ModifyPlan<KubectlConfig>): Promise<void> {
    switch (pc.name) {
      case 'shellCompletion': {
        await (pc.newValue === false ? this.removeCompletion() : this.addCompletion());
        break;
      }

      case 'context': {
        if (pc.newValue) {
          await this.useContext(pc.newValue as string);
        }

        break;
      }
    }
  }

  override async destroy(_plan: DestroyPlan<KubectlConfig>): Promise<void> {
    await this.removeCompletion();

    const { kind } = await findInstall('kubectl', BREW_FORMULA);
    if (kind === 'homebrew') {
      // minikube's formula depends on kubernetes-cli, and brew refuses to remove a formula something still needs
      const { data } = await getPty().spawnSafe(`brew uses --installed ${BREW_FORMULA}`, { interactive: true });
      const users = data.trim().split(/\s+/).filter((name) => /^[\w@.+-]+$/.test(name));
      if (users.length > 0) {
        Utils.log(`Leaving kubectl installed: ${users.join(', ')} from Homebrew still need it.`);
        return;
      }
    }

    await uninstallBinary('kubectl', BREW_FORMULA);
    Utils.log('Keeping ~/.kube/config, which holds your clusters and their credentials.');
  }

  private async install(): Promise<void> {
    if (Utils.isMacOS()) {
      await Utils.installViaPkgMgr(BREW_FORMULA, undefined, PackageManager.BREW);
      return;
    }

    // Arch packages kubectl. Debian, Ubuntu and Fedora only have it in a repository per Kubernetes minor version
    // (pkgs.k8s.io), so Codify installs the release binary the way the Kubernetes docs do.
    if (Utils.isArchBased()) {
      await Utils.installViaPkgMgr('kubectl');
      return;
    }

    const response = await fetch(STABLE_URL);
    if (!response.ok) {
      throw new Error(`Unable to look up the newest kubectl release at ${STABLE_URL} (HTTP ${response.status}).`);
    }

    const version = parseStableVersion(await response.text());
    await installReleaseBinary('kubectl', kubectlDownloadUrl(version, linuxArch()));
  }

  private async useContext(context: string): Promise<void> {
    const $ = getPty();
    const { status } = await $.spawnSafe(`kubectl config get-contexts -o name | grep -Fx -- ${shellArg(context)}`, { interactive: true });
    if (status !== SpawnStatus.SUCCESS) {
      throw new Error(`kubectl has no context named "${context}". Run kubectl config get-contexts to see the ones in ~/.kube/config: a cluster tool (minikube start, aws eks update-kubeconfig, gcloud container clusters get-credentials) adds them.`);
    }

    await $.spawn(`kubectl config use-context ${shellArg(context)}`, { interactive: true });
  }

  private async hasCompletion(): Promise<boolean> {
    for (const file of Utils.getShellRcFiles()) {
      if ((await FileUtils.fileExists(file)) && hasCompletion(await fs.readFile(file, 'utf8'))) {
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
      Utils.log(`Skipping kubectl's tab completion: Codify adds it to zsh and bash, and your shell is ${shell ?? 'unknown'}. kubectl completion --help shows how to add it to yours.`);
      return;
    }

    await FileUtils.addToStartupFile(completionLine(shell));
  }

  private async removeCompletion(): Promise<void> {
    for (const file of Utils.getShellRcFiles()) {
      if ((await FileUtils.fileExists(file)) && hasCompletion(await fs.readFile(file, 'utf8'))) {
        await FileUtils.removeLineFromFile(file, COMPLETION_REGEX);
      }
    }
  }
}
