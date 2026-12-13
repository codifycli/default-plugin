import {
  CreatePlan,
  ExampleConfig,
  Resource,
  ResourceSettings,
  SpawnStatus,
  getPty,
  Utils, FileUtils, PackageManager,
  z
} from '@codifycli/plugin-core';
import { OS, ResourceCategory, StringIndexedObject } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import semver from 'semver';

import { HashicorpReleaseInfo, HashicorpReleasesAPIResponse, TerraformVersionInfo } from './terraform-types.js';
import { codifySpawn } from '../../utils/codify-spawn.js';
import { assertSafeUnquotedPath, shellArg } from '../../utils/shell-escape.js';
import { downloadFile } from '../../utils/download.js';

export const schema = z.object({
  directory: z.string().optional().describe('Directory to install the terraform binary into. Defaults to /usr/local/bin.'),
  version: z.string().optional().describe('Terraform version to install: a release (1.10.3, or 1.10 for the newest 1.10.x), a range like ">=1.4" (any installed version inside it is kept, otherwise the newest release inside it is installed), "latest" (upgraded when a new release is out) or "current" (keeps the installed version). Defaults to the latest release.'),
})
  .describe('Installs the Terraform CLI, HashiCorp\'s infrastructure as code tool, optionally a specific version.');

const TERRAFORM_RELEASES_API_URL = 'https://api.releases.hashicorp.com/v1/releases/terraform';
const TERRAFORM_RELEASE_INFO_API_URL = (version: string) => `https://api.releases.hashicorp.com/v1/releases/terraform/${version}`;

export type TerraformConfig = z.infer<typeof schema>;

const defaultConfig: Partial<TerraformConfig> = {
  version: 'latest',
}

const exampleLatest: ExampleConfig = {
  title: 'Install Terraform at a pinned version',
  description: 'Install a specific version of Terraform to ensure reproducible infrastructure deployments across machines.',
  configs: [{
    type: 'terraform',
    version: '1.10.5',
  }]
}

const exampleCustomDir: ExampleConfig = {
  title: 'Install a pinned Terraform version to a custom directory',
  description: 'Install a specific Terraform version to a user-owned directory, avoiding the need for root permissions.',
  configs: [{
    type: 'terraform',
    version: '1.10.5',
    directory: '~/.local/bin',
  }]
}

export class TerraformResource extends Resource<TerraformConfig> {

  getSettings(): ResourceSettings<TerraformConfig> {
    return {
      id: 'terraform',
      requires: { linux: ['unzip'] },
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        directory: {
          type: 'directory',
        },
        version: {
          type: 'version',
          // plugin-core resolves ranges and keywords with these before create, so create gets a release number
          versions: { keywords: ['current', 'latest'], releases: () => this.listReleases() },
        }
      },
      refreshInput: {
        keys: ['directory', 'version'],
        defaultValues: {
          // Any value makes refresh read the installed version (import writes it, destroy only checks it exists)
          version: 'current',
        },
      },
      registry: {
        category: ResourceCategory.CLOUD_INFRASTRUCTURE,
        keywords: ['hashicorp', 'iac', 'tfenv'],
        homepage: 'https://developer.hashicorp.com/terraform',
        defaultConfig,
        exampleConfigs: {
          example1: exampleLatest,
          example2: exampleCustomDir,
        },
      },
    }
  }

  override async refresh(parameters: Partial<TerraformConfig>): Promise<Partial<TerraformConfig> | null> {
    const $ = getPty();

    const terraformInfo = await $.spawnSafe('which terraform');
    if (terraformInfo.status === SpawnStatus.ERROR) {
      return null;
    }

    const results: Partial<TerraformConfig> = {}
    if (parameters.directory) {
      const directory = terraformInfo.data.trim();

      // which command returns the directory with the binary included. For Ex: /usr/local/bin/terraform. Remove the terraform and return.
      results.directory = directory.slice(0, Math.max(0, directory.lastIndexOf('/')));
    }

    if (parameters.version) {
      const versionQuery = await $.spawn('terraform version -json');
      const versionJson = JSON.parse(versionQuery.data.trim().replaceAll('\n', '')) as TerraformVersionInfo;
      const installedVersion = versionJson.terraform_version;

      // plugin-core reports it as "latest", ">=1.4" and so on when it fits the config
      results.version = installedVersion;
    }

    return results;
  }

  override async create(plan: CreatePlan<TerraformConfig>): Promise<void> {
    const { version } = plan.desiredConfig;
    const isArm = await Utils.isArmArch()
    const directory = plan.desiredConfig.directory ?? '/usr/local/bin';
    const $ = getPty();

    // A release number: plugin-core resolved latest, current and ranges with listReleases() during the plan
    const releaseInfo = await (version ? this.getReleaseInfo(version) : this.getLatestTerraformInfo());
    if (!releaseInfo) {
      throw new Error(`Resource ${this.getSettings().id} unable to resolve Terraform download url ${version}`);
    }

    const downloadUrl = await this.getDownloadUrl(releaseInfo, isArm);
    if (!downloadUrl) {
      throw new Error(`Resource ${this.getSettings().id}. Could not parse download url for arch ${isArm ? 'arm64' : 'amd64'}, os: darwin, and version: ${version}. 
${JSON.stringify(releaseInfo, null, 2)}
      `);
    }
    
    // Create a temporary tmp dir
    const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'terraform-'));

    // unzip isn't installed by default on some Linux distros
    const unzipCheck = await $.spawnSafe('which unzip');
    if (unzipCheck.status === SpawnStatus.ERROR) {
      await Utils.installViaPkgMgr('unzip');
    }

    // Download and unzip the terraform binary
    await downloadFile(downloadUrl, path.join(temporaryDir, 'terraform.zip'));
    await $.spawn('unzip -q terraform.zip', { cwd: temporaryDir });

    // Ensure that /usr/local/bin exists. If not then create it
    await (directory === '/usr/local/bin' ? this.createBinDirectoryIfNotExists() : this.createDirectoryIfNotExists(directory));

    await $.spawn(`mv ./terraform ${shellArg(directory)}`, { cwd: temporaryDir, requiresRoot: true })
    await $.spawn(`rm -rf ${shellArg(temporaryDir)}`)

    if (!(await Utils.isDirectoryOnPath(directory))) {
      assertSafeUnquotedPath(directory, 'terraform directory');
      await FileUtils.addToShellRc(`export PATH=$PATH:${directory}`);
    }
  }

  override async destroy(): Promise<void> {
    const $ = getPty();
    const installLocationQuery = await $.spawnSafe('which terraform', { interactive: true });
    if (installLocationQuery.status === SpawnStatus.ERROR) {
      return;
    }

    const installLocation = installLocationQuery.data.trim();

    if (installLocation.includes('homebrew')) {
      await Utils.uninstallViaPkgMgr('terraform', undefined, PackageManager.BREW);
      return;
    }

    await $.spawn(`rm ${shellArg(installLocation)}`, { requiresRoot: true });
    const directory = installLocation.slice(0, Math.max(0, installLocation.lastIndexOf('/')));
    await FileUtils.removeLineFromShellRc(`export PATH=$PATH:${directory}`);
  }

  private async getLatestTerraformInfo(): Promise<HashicorpReleaseInfo> {
    const terraformVersionQuery = await fetch(TERRAFORM_RELEASES_API_URL)
    if (!terraformVersionQuery.ok) {
      throw new Error(`Resource ${this.getSettings().id}. Un-able to fetch Terraform version list`)
    }

    const json = await terraformVersionQuery.json() as HashicorpReleasesAPIResponse;

    // TODO: Allow pre-release builds here in the future
    return json
      .filter((r) => !r.is_prerelease)
      .sort((a, b) =>
        semver.rcompare(a.version, b.version)
      )[0];
  }

  /**
   * Every stable Terraform release. HashiCorp's API returns 20 releases a page, newest first; `after` takes the
   * creation time of the last one to get the next page.
   */
  private async listReleases(): Promise<string[]> {
    const versions: string[] = [];
    let after: null | string = null;

    for (let page = 0; page < 30; page++) {
      const url = `${TERRAFORM_RELEASES_API_URL}?limit=20${after ? `&after=${encodeURIComponent(after)}` : ''}`;
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Unable to fetch the Terraform releases (${response.status})`);
      }

      const releases = await response.json() as HashicorpReleasesAPIResponse;
      versions.push(...releases.filter((r) => !r.is_prerelease).map((r) => r.version));
      if (releases.length < 20) {
        break;
      }

      after = releases.at(-1)!.timestamp_created;
    }

    return versions;
  }

  private async getReleaseInfo(version: string): Promise<HashicorpReleaseInfo | null> {
    const terraformVersionQuery = await fetch(TERRAFORM_RELEASE_INFO_API_URL(version))
    if (!terraformVersionQuery.ok) {
      return null;
    }

    return terraformVersionQuery.json()
  }

  private async getDownloadUrl(releaseInfo: HashicorpReleaseInfo, isArm: boolean): Promise<null | string> {
    const arch = isArm ? 'arm64' : 'amd64';
    const osParam = os.platform() === 'darwin' ? 'darwin' : 'linux';

    const build = releaseInfo.builds.find((b) => b.arch === arch && b.os === osParam);
    if (!build) {
      return null;
    }

    return build.url;
  }

  private async createBinDirectoryIfNotExists(): Promise<void> {
    let lstat = null;
    try {
      lstat = await fs.lstat('/usr/local/bin')
    } catch {}

    if (lstat && lstat.isDirectory()) {
      return;
    }

    if (lstat && !lstat.isDirectory()) {
      throw new Error('Found file at /usr/local/bin. Cannot create a directory there')
    }

    await codifySpawn('sudo mkdir -p -m 775 /usr/local/bin')
  }

  async createDirectoryIfNotExists(path: string): Promise<void> {
    let lstat = null;
    try {
      lstat = await fs.lstat(path)
    } catch {}

    if (lstat && lstat.isDirectory()) {
      return;
    }

    if (lstat && !lstat.isDirectory()) {
      throw new Error(`Found file at ${path}. Cannot create a directory there`)
    }

    await fs.mkdir(path, { recursive: true })
  }
}
