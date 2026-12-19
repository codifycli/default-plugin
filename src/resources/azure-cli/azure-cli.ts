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

import { aptSourceExists, debArchitecture, writeRootFile } from '../browsers/linux-install.js';
import { downloadFile } from '../../utils/download.js';
import { shellArg, shellArgs } from '../../utils/shell-escape.js';
import {
  APT_KEY_PATH,
  APT_KEY_URL,
  APT_REPO_URL,
  APT_SOURCES_PATH,
  AZ_ENV,
  CODIFY_MARKER,
  EXTENSION_NAME_REGEX,
  RPM_REPO_PATH,
  aptSources,
  aptSuite,
  azInstallKind,
  fallbackAptSuite,
  isSameSubscription,
  loginCommand,
  parseAccount,
  parseOsRelease,
  rpmRepoFile,
  rpmRepository,
} from './azure-cli-utils.js';
import { AzureCliExtensionsParameter } from './extensions-parameter.js';

// A cask now, a formula on older Homebrew
const BREW_FORMULA = 'azure-cli';
const LINUX_PACKAGE = 'azure-cli';

export const schema = z.object({
  extensions: z.array(z.string().regex(EXTENSION_NAME_REGEX).describe('An extension name, e.g. "azure-devops".'))
    .optional()
    .describe('Azure CLI extensions to add (az extension add), e.g. ["azure-devops", "containerapp", "aks-preview"]. Extensions you added yourself stay.'),
  interactiveLogin: z.boolean().optional()
    .describe('Sign in to Azure (az login) when no account is signed in yet. It opens the browser, or prints a code to enter at microsoft.com/devicelogin on a Linux machine without a desktop.'),
  subscription: z.string().optional()
    .describe('The subscription az commands use by default (az account set), by name or id, e.g. "Contoso Production". Needs a signed in account.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/azure-cli/README.md' })
  .describe('Installs the Microsoft Azure CLI (az) from Homebrew or Microsoft\'s apt and dnf repositories, adds az extensions like azure-devops and containerapp, signs you in to Azure and picks the default subscription.');

export type AzureCliConfig = z.infer<typeof schema>;

const defaultConfig: Partial<AzureCliConfig> = {
  extensions: [],
  interactiveLogin: true,
}

const exampleSignedIn: ExampleConfig = {
  title: 'Signed in Azure CLI for a subscription',
  description: 'Install az, sign in through the browser and make your team\'s subscription the default for every command.',
  configs: [{
    type: 'azure-cli',
    interactiveLogin: true,
    subscription: 'Contoso Production',
  }],
}

const exampleAks: ExampleConfig = {
  title: 'Azure CLI for AKS and Container Apps',
  description: 'Install az with the Container Apps and Azure DevOps extensions, plus kubectl and Helm for the AKS clusters az connects you to.',
  configs: [
    {
      type: 'azure-cli',
      extensions: ['containerapp', 'azure-devops'],
      interactiveLogin: true,
    },
    { type: 'kubectl', shellCompletion: true },
    { type: 'helm' },
  ],
}

/** A false value means "don't care": Codify never signs anyone out */
const signedInIsEqual = (desired: unknown, current: unknown) => !desired || Boolean(current);

export class AzureCliResource extends Resource<AzureCliConfig> {
  getSettings(): ResourceSettings<AzureCliConfig> {
    return {
      id: 'azure-cli',
      requires: { macOS: ['homebrew'] },
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        extensions: { stateful: new AzureCliExtensionsParameter(), order: 1, primary: true, destroyItems: true },
        interactiveLogin: { type: 'boolean', canModify: true, isEqual: signedInIsEqual },
        subscription: { canModify: true, primary: true },
      },
      registry: {
        category: ResourceCategory.CLOUD_INFRASTRUCTURE,
        keywords: ['azure', 'az', 'microsoft', 'aks', 'cloud', 'entra', 'azure-devops', 'container-apps'],
        homepage: 'https://learn.microsoft.com/cli/azure/',
        alternatives: ['aws-cli', 'gcloud'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleSignedIn,
          example2: exampleAks,
        },
      },
    }
  }

  override async refresh(parameters: Partial<AzureCliConfig>): Promise<Partial<AzureCliConfig> | null> {
    const $ = getPty();
    if ((await $.spawnSafe('which az')).status !== SpawnStatus.SUCCESS) {
      return null;
    }

    const result: Partial<AzureCliConfig> = {};
    if (parameters.interactiveLogin === undefined && parameters.subscription === undefined) {
      return result;
    }

    const { status, data } = await $.spawnSafe('az account show -o json --only-show-errors', { env: AZ_ENV });
    const account = status === SpawnStatus.SUCCESS ? parseAccount(data) : undefined;

    if (parameters.interactiveLogin !== undefined) {
      result.interactiveLogin = Boolean(account);
    }

    if (parameters.subscription !== undefined && account) {
      // Report it the way the config wrote it (name or id), so the plan converges
      result.subscription = isSameSubscription(parameters.subscription, account) ? parameters.subscription : account.name || account.id;
    }

    return result;
  }

  override async create(plan: CreatePlan<AzureCliConfig>): Promise<void> {
    await this.install();

    const config = plan.desiredConfig;
    if (config.interactiveLogin) {
      await this.login();
    }

    if (config.subscription) {
      await this.setSubscription(config.subscription, Boolean(config.interactiveLogin));
    }
  }

  override async modify(pc: ParameterChange<AzureCliConfig>, plan: ModifyPlan<AzureCliConfig>): Promise<void> {
    switch (pc.name) {
      case 'interactiveLogin': {
        if (pc.newValue && !(await this.isSignedIn())) {
          await this.login();
        }

        break;
      }

      case 'subscription': {
        if (pc.newValue) {
          await this.setSubscription(pc.newValue as string, Boolean(plan.desiredConfig.interactiveLogin));
        }

        break;
      }
    }
  }

  override async destroy(_plan: DestroyPlan<AzureCliConfig>): Promise<void> {
    const $ = getPty();
    const { data, status } = await $.spawnSafe('command -v az', { interactive: true });
    const found = status === SpawnStatus.SUCCESS ? data.trim().split('\n').at(-1)!.trim() : '';
    const realPath = found.startsWith('/') ? await fs.realpath(found).catch(() => found) : '';

    switch (azInstallKind(realPath)) {
      case 'homebrew': {
        await Utils.uninstallViaPkgMgr(BREW_FORMULA, undefined, PackageManager.BREW);
        break;
      }

      case 'homebrew-cask': {
        await Utils.uninstallViaPkgMgr(BREW_FORMULA, { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW);
        break;
      }

      case 'package-manager': {
        await Utils.uninstallViaPkgMgr(LINUX_PACKAGE);
        await this.removeRepository();
        break;
      }

      default: {
        if (realPath) {
          Utils.log(`Leaving az at ${realPath}: it wasn't installed by Homebrew, apt, dnf or pacman (pip, a script or snap). Remove it the way you installed it.`);
        }
      }
    }

    Utils.log('Keeping ~/.azure, which holds your Azure sign-in, settings and extensions. Run az logout before removing the CLI to sign out, or delete the folder.');
  }

  private async install(): Promise<void> {
    if (Utils.isMacOS()) {
      // Homebrew installs the azure-cli cask (it used to be a formula)
      await Utils.installViaPkgMgr(BREW_FORMULA, undefined, PackageManager.BREW);
      return;
    }

    // Arch packages the Azure CLI in its official repositories
    if (Utils.isArchBased()) {
      await Utils.installViaPkgMgr(LINUX_PACKAGE);
      return;
    }

    const osRelease = parseOsRelease(await fs.readFile('/etc/os-release', 'utf8').catch(() => ''));
    if (Utils.isDebianBased()) {
      await this.addAptRepository(osRelease);
    } else if (Utils.isRedhatBased()) {
      await this.addRpmRepository(osRelease);
    } else {
      throw new Error('Codify installs the Azure CLI with Homebrew, apt, dnf or pacman, and this system has none of them. See https://learn.microsoft.com/cli/azure/install-azure-cli-linux for other ways.');
    }

    // apt-get update runs first, so the new repository's packages are found
    await Utils.installViaPkgMgr(LINUX_PACKAGE);
  }

  private async addAptRepository(osRelease: Record<string, string>): Promise<void> {
    if (await aptSourceExists('packages.microsoft.com/repos/azure-cli')) {
      Utils.log('Using the Azure CLI apt repository that is already set up in /etc/apt/sources.list.d.');
      return;
    }

    let suite = aptSuite(osRelease);
    if (!suite || !(await this.suiteExists(suite))) {
      const fallback = fallbackAptSuite(osRelease);
      Utils.log(`Microsoft doesn't build the Azure CLI for ${suite ?? 'this release'} yet: using the packages for ${fallback}.`);
      suite = fallback;
    }

    Utils.log(`Adding Microsoft's Azure CLI repository (${APT_SOURCES_PATH}) and its signing key (${APT_KEY_PATH}).`);
    await downloadFile(APT_KEY_URL, APT_KEY_PATH, { requiresRoot: true });
    await writeRootFile(APT_SOURCES_PATH, aptSources(suite, await debArchitecture()));
  }

  private async addRpmRepository(osRelease: Record<string, string>): Promise<void> {
    const { status } = await getPty().spawnSafe('grep -rqsE "packages.microsoft.com/(rhel|yumrepos/azure-cli)" /etc/yum.repos.d');
    if (status === SpawnStatus.SUCCESS) {
      Utils.log('Using the Microsoft repository that is already set up in /etc/yum.repos.d.');
      return;
    }

    const repository = rpmRepository(osRelease);
    Utils.log(`Adding Microsoft's repository for the Azure CLI (${RPM_REPO_PATH}).`);
    await getPty().spawn(`rpm --import ${shellArg(repository.gpgkey)}`, { requiresRoot: true });
    await writeRootFile(RPM_REPO_PATH, rpmRepoFile(repository));
  }

  /** Whether Microsoft's repository has a suite (dists/<suite>/Release) for this release */
  private async suiteExists(suite: string): Promise<boolean> {
    try {
      const response = await fetch(`${APT_REPO_URL}dists/${suite}/Release`, { method: 'HEAD' });
      return response.ok;
    } catch {
      // Offline or blocked: try the release's own suite, apt will say what's wrong
      return true;
    }
  }

  /** Removes the repository files Codify wrote. Files someone else wrote (they have no marker) stay. */
  private async removeRepository(): Promise<void> {
    const ours: string[] = [];
    for (const file of [APT_SOURCES_PATH, RPM_REPO_PATH]) {
      const contents = await fs.readFile(file, 'utf8').catch(() => '');
      if (contents.startsWith(CODIFY_MARKER)) {
        ours.push(file);
      }
    }

    // The key only signs Codify's apt source (it has its own name)
    const keyExists = await fs.access(APT_KEY_PATH).then(() => true, () => false);
    if (keyExists) {
      ours.push(APT_KEY_PATH);
    }

    if (ours.length > 0) {
      Utils.log(`Removing ${ours.join(', ')}.`);
      await getPty().spawn(`rm -f ${shellArgs(ours)}`, { requiresRoot: true });
    }
  }

  private async isSignedIn(): Promise<boolean> {
    const { status } = await getPty().spawnSafe('az account show --only-show-errors', { interactive: true, env: AZ_ENV });
    return status === SpawnStatus.SUCCESS;
  }

  private async login(): Promise<void> {
    if (await this.isSignedIn()) {
      return;
    }

    await getPty().spawn(loginCommand(Utils.isLinux()), { interactive: true, stdin: true, env: AZ_ENV });
  }

  private async setSubscription(subscription: string, canLogin: boolean): Promise<void> {
    if (!(await this.isSignedIn())) {
      if (!canLogin) {
        throw new Error(`Unable to select the subscription "${subscription}": no Azure account is signed in. Add "interactiveLogin": true or run az login first.`);
      }

      await this.login();
    }

    const { status, data } = await getPty().spawnSafe(
      `az account set --subscription ${shellArg(subscription)} --only-show-errors`,
      { interactive: true, env: AZ_ENV },
    );

    if (status !== SpawnStatus.SUCCESS) {
      throw new Error(`Unable to select the subscription "${subscription}". az account list --output table shows the ones your account can use.\n${data.trim()}`);
    }
  }
}
