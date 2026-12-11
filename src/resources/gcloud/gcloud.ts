import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  FileUtils as CoreFileUtils,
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
import os from 'node:os';
import path from 'node:path';

import { FileUtils } from '../../utils/file-utils.js';
import { requiresOnMacOS } from '../../utils/requires.js';
import { shellArg } from '../../utils/shell-escape.js';
import { ComponentsParameter } from './components-parameter.js';
import { NO_PROMPTS_ENV, gcloudCommand, sdkDir } from './gcloud-cli.js';
import {
  GCLOUD_CASKS,
  adcPath,
  archiveUrl,
  detectInstall,
  linuxSdkDir,
  parseActiveAccount,
  parseProject,
  pathLine,
} from './gcloud-utils.js';

export const schema = z.object({
  components: z.array(z.string()).optional()
    .describe('Extra gcloud components to install, e.g. ["kubectl", "gke-gcloud-auth-plugin", "cloud-firestore-emulator", "pubsub-emulator", "beta"]. gcloud components list shows them all.'),
  project: z.string().optional()
    .describe('The Google Cloud project gcloud uses when a command has no --project, e.g. my-app-prod (gcloud config set project).'),
  interactiveLogin: z.boolean().optional()
    .describe('Sign in to Google Cloud through the browser (gcloud auth login) when no account is signed in yet.'),
  applicationDefaultCredentials: z.boolean().optional()
    .describe('Also sign in for application default credentials (gcloud auth application-default login), which client libraries, Terraform and local emulators use. This is a second browser sign-in.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/gcloud/README.md' })
  .describe('Installs the Google Cloud CLI (gcloud, gsutil, bq) with the components you list, like kubectl and the GKE auth plugin, sets the default project and signs you in to Google Cloud.');

export type GcloudConfig = z.infer<typeof schema>;

const defaultConfig: Partial<GcloudConfig> = {
  components: [],
  project: '<Replace me here!>',
  interactiveLogin: true,
}

const exampleSignedIn: ExampleConfig = {
  title: 'Signed in gcloud for a project',
  description: 'Install gcloud, sign in through the browser for the CLI and for client libraries, and point it at your project.',
  configs: [{
    type: 'gcloud',
    project: 'my-app-prod',
    interactiveLogin: true,
    applicationDefaultCredentials: true,
  }]
}

const exampleGke: ExampleConfig = {
  title: 'kubectl for Google Kubernetes Engine',
  description: 'Install gcloud with kubectl and the GKE auth plugin that kubectl needs to sign in to GKE clusters.',
  configs: [{
    type: 'gcloud',
    components: ['kubectl', 'gke-gcloud-auth-plugin'],
    project: 'my-app-prod',
    interactiveLogin: true,
  }]
}

/** A false value means "don't care": Codify never signs anyone out */
const signedInIsEqual = (desired: unknown, current: unknown) => !desired || Boolean(current);

export class GcloudResource extends Resource<GcloudConfig> {
  getSettings(): ResourceSettings<GcloudConfig> {
    return {
      id: 'gcloud',
      requires: requiresOnMacOS('homebrew'),
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      dependencies: [...Utils.isMacOS() ? ['homebrew'] : []],
      parameterSettings: {
        components: { stateful: new ComponentsParameter(), primary: true, destroyItems: true },
        project: { canModify: true, primary: true },
        interactiveLogin: { type: 'boolean', canModify: true, isEqual: signedInIsEqual },
        applicationDefaultCredentials: { type: 'boolean', canModify: true, isEqual: signedInIsEqual },
      },
      registry: {
        category: ResourceCategory.CLOUD_INFRASTRUCTURE,
        keywords: ['google-cloud', 'gcp', 'google-cloud-sdk', 'gke', 'cloud-run', 'kubectl', 'gsutil', 'bigquery', 'firebase'],
        homepage: 'https://cloud.google.com/sdk',
        defaultConfig,
        exampleConfigs: {
          example1: exampleSignedIn,
          example2: exampleGke,
        },
      },
    }
  }

  override async refresh(): Promise<Partial<GcloudConfig> | null> {
    const $ = getPty();
    const { status } = await $.spawnSafe('which gcloud');
    if (status !== SpawnStatus.SUCCESS) {
      return null;
    }

    const project = await $.spawnSafe('gcloud config get-value project 2>/dev/null', { env: NO_PROMPTS_ENV });
    const account = await $.spawnSafe('gcloud auth list --filter=status:ACTIVE --format="value(account)" 2>/dev/null', { env: NO_PROMPTS_ENV });

    return {
      project: project.status === SpawnStatus.SUCCESS ? parseProject(project.data) : undefined,
      interactiveLogin: account.status === SpawnStatus.SUCCESS && Boolean(parseActiveAccount(account.data)),
      applicationDefaultCredentials: await FileUtils.fileExists(adcPath()),
    };
  }

  override async create(plan: CreatePlan<GcloudConfig>): Promise<void> {
    await (Utils.isMacOS() ? this.installOnMacOs() : this.installOnLinux());
    await this.addSdkToPath();

    const config = plan.desiredConfig;
    if (config.project) {
      await this.setProject(config.project);
    }

    if (config.interactiveLogin) {
      await this.login();
    }

    if (config.applicationDefaultCredentials) {
      await this.loginApplicationDefault();
    }
  }

  override async modify(pc: ParameterChange<GcloudConfig>, _plan: ModifyPlan<GcloudConfig>): Promise<void> {
    switch (pc.name) {
      case 'project': {
        if (pc.newValue) {
          await this.setProject(pc.newValue as string);
        } else {
          await this.run('config unset project');
        }

        break;
      }

      case 'interactiveLogin': {
        if (pc.newValue) {
          await this.login();
        }

        break;
      }

      case 'applicationDefaultCredentials': {
        if (pc.newValue) {
          await this.loginApplicationDefault();
        }

        break;
      }
    }
  }

  override async destroy(_plan: DestroyPlan<GcloudConfig>): Promise<void> {
    const $ = getPty();
    const { data, status } = await $.spawnSafe('command -v gcloud', { interactive: true });
    const resolved = status === SpawnStatus.SUCCESS ? await fs.realpath(data.trim()).catch(() => data.trim()) : '';

    await this.removeSdkFromPath();

    switch (detectInstall(resolved)) {
      case 'codify-linux': {
        await fs.rm(linuxSdkDir(), { recursive: true, force: true });
        break;
      }

      case 'homebrew': {
        await this.uninstallCask();
        break;
      }

      case 'apt-or-dnf': {
        await Utils.uninstallViaPkgMgr('google-cloud-cli');
        break;
      }

      default: {
        if (resolved) {
          Utils.log(`Leaving gcloud at ${resolved}: it wasn't installed by Codify, Homebrew, apt or dnf. Remove it the way you installed it.`);
        }
      }
    }

    Utils.log(`Keeping your gcloud sign-ins and settings in ${path.dirname(adcPath())}. Delete the folder to sign out everywhere.`);
  }

  private async installOnMacOs(): Promise<void> {
    await Utils.installViaPkgMgr('gcloud-cli', { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW);
  }

  private async installOnLinux(): Promise<void> {
    const $ = getPty();
    const directory = linuxSdkDir();
    if (await FileUtils.fileExists(path.join(directory, 'bin', 'gcloud'))) {
      Utils.log(`Using the Google Cloud CLI that is already in ${directory}.`);
      return;
    }

    const arm = await Utils.isArmArch();
    // Only the x86_64 archive bundles Python
    if (arm && (await $.spawnSafe('which python3')).status !== SpawnStatus.SUCCESS) {
      Utils.log('Installing python3, which the Google Cloud CLI needs on ARM Linux.');
      await Utils.installViaPkgMgr('python3');
    }

    const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-gcloud-'));
    try {
      const archive = path.join(temporaryDir, 'gcloud.tar.gz');
      await CoreFileUtils.downloadFile(archiveUrl('linux', arm), archive);
      await $.spawn(`tar -xzf ${shellArg(archive)} -C ${shellArg(path.dirname(directory))}`);
    } finally {
      await fs.rm(temporaryDir, { recursive: true, force: true });
    }

    // PATH and completion are handled by Codify, so the installer changes no startup files
    await $.spawn(
      `${shellArg(path.join(directory, 'install.sh'))} --quiet --usage-reporting=false --path-update=false --command-completion=false`,
      { env: NO_PROMPTS_ENV },
    );
  }

  private async uninstallCask(): Promise<void> {
    const $ = getPty();
    for (const cask of GCLOUD_CASKS) {
      const { status } = await $.spawnSafe(`brew list --cask ${cask}`, { interactive: true });
      if (status === SpawnStatus.SUCCESS) {
        await Utils.uninstallViaPkgMgr(cask, { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW);
      }
    }
  }

  private async addSdkToPath(): Promise<void> {
    const line = pathLine(await sdkDir());
    const shellRc = Utils.getPrimaryShellRc();
    const contents = (await FileUtils.fileExists(shellRc)) ? await fs.readFile(shellRc, 'utf8') : '';
    if (!contents.includes(line)) {
      await FileUtils.addToStartupFile(line);
    }
  }

  private async removeSdkFromPath(): Promise<void> {
    const shellRc = Utils.getPrimaryShellRc();
    const line = pathLine(await sdkDir());
    if ((await FileUtils.fileExists(shellRc)) && (await fs.readFile(shellRc, 'utf8')).includes(line)) {
      await FileUtils.removeLineFromFile(shellRc, line);
    }
  }

  private async setProject(project: string): Promise<void> {
    await this.run(`config set project ${shellArg(project)}`);
  }

  private async login(): Promise<void> {
    const $ = getPty();
    const gcloud = await gcloudCommand();
    await $.spawn(`${gcloud} auth login`, { interactive: true, stdin: true });
  }

  private async loginApplicationDefault(): Promise<void> {
    const $ = getPty();
    const gcloud = await gcloudCommand();
    await $.spawn(`${gcloud} auth application-default login`, { interactive: true, stdin: true });
  }

  private async run(args: string): Promise<void> {
    const $ = getPty();
    const gcloud = await gcloudCommand();
    await $.spawn(`${gcloud} ${args} --quiet`, { interactive: true, env: NO_PROMPTS_ENV });
  }
}
