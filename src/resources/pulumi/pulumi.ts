import {
  ApplyNotes,
  CodifyCliSender,
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  FileUtils,
  PackageManager,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import path from 'node:path';

import { runInstallScript } from '../../utils/download.js';
import { PulumiBackendParameter } from './backend-parameter.js';
import { BACKEND_REGEX, INSTALL_SCRIPT_URL, pulumiBinDir } from './pulumi-utils.js';

export const schema = z.object({
  backend: z.string().regex(BACKEND_REGEX).optional()
    .describe('Where Pulumi keeps the state of your stacks (pulumi login): "local" for files in ~/.pulumi on this computer, "cloud" for Pulumi Cloud (asks for an access token or a browser login unless PULUMI_ACCESS_TOKEN is set), or a URL such as "s3://my-pulumi-state", "gs://my-bucket", "azblob://my-container" or "file://~/pulumi-state". Stacks in a backend you switch away from stay there.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/pulumi/README.md' })
  .describe('Installs the Pulumi CLI, the infrastructure as code tool that describes cloud resources (AWS, Azure, Google Cloud, Kubernetes) in TypeScript, Python or Go, and logs in to the backend that keeps your stacks\' state.');

export type PulumiConfig = z.infer<typeof schema>;

const defaultConfig: Partial<PulumiConfig> = {
  backend: 'local',
}

const exampleLocal: ExampleConfig = {
  title: 'Pulumi with state on this computer',
  description: 'Install Pulumi and keep the state of your stacks in ~/.pulumi, so you can try it without a Pulumi Cloud account.',
  configs: [{
    type: 'pulumi',
    backend: 'local',
  }],
}

const exampleAws: ExampleConfig = {
  title: 'Pulumi for AWS in TypeScript',
  description: 'Install Node.js, the AWS CLI and Pulumi, with stack state in an S3 bucket your team shares (use your own bucket name).',
  configs: [
    { type: 'node', version: 'lts' },
    { type: 'aws-cli' },
    { type: 'pulumi', backend: 's3://my-team-pulumi-state' },
  ],
}

export class PulumiResource extends Resource<PulumiConfig> {
  getSettings(): ResourceSettings<PulumiConfig> {
    return {
      id: 'pulumi',
      requires: { macOS: ['homebrew'], linux: ['curl'] },
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      // The language runtime and the cloud's CLI come first, so a backend in a bucket can use the cloud's login
      dependencies: ['node', 'python', 'go', 'aws-cli', 'gcloud', 'azure-cli'],
      parameterSettings: {
        backend: { stateful: new PulumiBackendParameter(), primary: true },
      },
      destroy: { removeStatefulParametersFirst: true },
      registry: {
        category: ResourceCategory.CLOUD_INFRASTRUCTURE,
        keywords: ['iac', 'infrastructure-as-code', 'aws', 'azure', 'gcp', 'kubernetes', 'terraform', 'stacks'],
        homepage: 'https://www.pulumi.com',
        alternatives: ['terraform'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleLocal,
          example2: exampleAws,
        },
      },
    };
  }

  override async refresh(): Promise<Partial<PulumiConfig> | null> {
    const { status } = await getPty().spawnSafe('command -v pulumi');
    if (status === SpawnStatus.SUCCESS) return {};

    // Installed by the script, but the shell hasn't picked up ~/.pulumi/bin yet
    return await FileUtils.fileExists(path.join(pulumiBinDir(), 'pulumi')) ? {} : null;
  }

  override async create(_plan: CreatePlan<PulumiConfig>): Promise<void> {
    if (Utils.isMacOS()) {
      await Utils.installViaPkgMgr('pulumi', undefined, PackageManager.BREW);
      return;
    }

    // Pulumi isn't in apt or dnf. The official script unpacks it into ~/.pulumi/bin; Codify adds that to PATH itself
    // (--no-edit-path) so it can take the line out again
    const binDir = pulumiBinDir();
    await runInstallScript(INSTALL_SCRIPT_URL, { args: ['--silent', '--no-edit-path'] });
    Utils.log(`Adding ${binDir} to PATH in your shell startup file.`);
    await FileUtils.addPathToShellRc(binDir, false);
    process.env.PATH = `${binDir}:${process.env.PATH ?? ''}`;
    CodifyCliSender.sendApplyNote(ApplyNotes.NEW_SHELL_REQUIRED, 'pulumi');
  }

  override async destroy(_plan: DestroyPlan<PulumiConfig>): Promise<void> {
    const binDir = pulumiBinDir();
    if (Utils.isMacOS()) {
      await Utils.uninstallViaPkgMgr('pulumi', undefined, PackageManager.BREW);
    }

    if (await FileUtils.dirExists(binDir)) {
      await fs.rm(binDir, { recursive: true, force: true });
      Utils.log(`Removing ${binDir} from PATH in your shell startup file.`);
      await FileUtils.removePathFromShellRc(binDir);
    }

    Utils.log('Kept ~/.pulumi: it holds the state of stacks in the local backend, your saved logins and downloaded provider plugins. Destroy your stacks first (pulumi destroy) if they still have cloud resources, then delete the folder to free the space.');
  }
}
