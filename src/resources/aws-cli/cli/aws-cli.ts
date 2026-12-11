import { Resource, ResourceSettings, SpawnStatus, Utils, PackageManager, getPty, FileUtils, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory, StringIndexedObject } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { shellArg } from '../../../utils/shell-escape.js';
import { exampleAwsCliConfigs } from '../examples.js';
import { downloadFile } from '../../../utils/download.js';

export const schema = z.object({})
  .describe('Installs version 2 of the AWS CLI, the aws command for managing Amazon Web Services from the terminal.');

export type AwsCliConfig = z.infer<typeof schema>;

export class AwsCliResource extends Resource<AwsCliConfig> {

  getSettings(): ResourceSettings<AwsCliConfig> {
    return {
      schema,
      operatingSystems: [OS.Darwin, OS.Linux],
      id: 'aws-cli',
      // Apple silicon Macs install it with Homebrew (Amazon's .pkg needs Rosetta there), so Homebrew is required on macOS
      requires: { macOS: ['homebrew'], linux: ['unzip'] },
      registry: {
        category: ResourceCategory.CLOUD_INFRASTRUCTURE,
        keywords: ['aws', 'amazon'],
        homepage: 'https://aws.amazon.com/cli/',
        exampleConfigs: {
          ...exampleAwsCliConfigs,
        },
      },
    };
  }

  override async refresh(): Promise<Partial<AwsCliConfig> | null> {
    const $ = getPty();

    const awsCliInfo = await $.spawnSafe('which aws');

    if (awsCliInfo.status === SpawnStatus.ERROR) {
      return null;
    }

    return {};
  }

  override async create(): Promise<void> {
    const $ = getPty();

    // Amazon has not released a standalone way to install arm aws-cli. See: https://github.com/aws/aws-cli/issues/7252
    // Prefer the homebrew version on M1
    const isArmArch = await Utils.isArmArch();

    if (Utils.isMacOS()) {
      const isRosettaInstalled = await Utils.isRosetta2Installed()
      const isHomebrewInstalled = await Utils.isHomebrewInstalled();

      if (isArmArch && isHomebrewInstalled) {
        await Utils.installViaPkgMgr('awscli', undefined, PackageManager.BREW)

      } else if (!isArmArch || isRosettaInstalled) {
        const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-aws-cli-'));
        try {
          const pkg = path.join(temporaryDir, 'AWSCLIV2.pkg');
          await downloadFile('https://awscli.amazonaws.com/AWSCLIV2.pkg', pkg);
          await $.spawn(`installer -pkg ${shellArg(pkg)} -target /`, { requiresRoot: true });
        } finally {
          await fs.rm(temporaryDir, { recursive: true, force: true });
        }

      } else {
        // This covers arm arch + Homebrew is not installed
        throw new Error(`Resource: 'aws-cli'. This plugin prefers installing AWS-CLI via homebrew for M1 macs.
AWS has not updated the standalone installer to support M1 macs. See: https://github.com/aws/aws-cli/issues/7252. 

Homebrew can be installed by adding: 
{
  "type": "homebrew",
}

Or enable rosetta 2 using the below command and re-run:

softwareupdate --install-rosetta
      `);
      }
    } else if (Utils.isLinux()) {
      const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-aws-cli'));

      // Detect architecture and use appropriate download link
      const downloadUrl = isArmArch
        ? 'https://awscli.amazonaws.com/awscli-exe-linux-aarch64.zip'
        : 'https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip';

      const unzipCheck = await $.spawnSafe('which unzip');
      if (unzipCheck.status === SpawnStatus.ERROR) {
        await Utils.installViaPkgMgr('unzip');
      }

      await FileUtils.downloadFile(downloadUrl, path.join(tmpDir, 'awscliv2.zip'));
      await $.spawn('unzip -q awscliv2.zip', { cwd: tmpDir });
      await $.spawn('./aws/install', { cwd: tmpDir, requiresRoot: true });
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  }

  override async destroy(): Promise<void> {
    const $ = getPty();

    const installLocation = await this.findInstallLocation();
    if (!installLocation) {
      return;
    }

    if (installLocation.includes('homebrew')) {
      await Utils.uninstallViaPkgMgr('awscli', undefined, PackageManager.BREW);
      return;
    }

    if (Utils.isLinux()) {
      // Remove symlinks from bin dir
      await $.spawnSafe(`rm -f ${shellArg(installLocation)}`, { requiresRoot: true });
      await $.spawnSafe(`rm -f ${shellArg(`${installLocation}_completer`)}`, { requiresRoot: true });

      // Remove the install directory (always /usr/local/aws-cli for the standalone installer)
      await $.spawnSafe('rm -rf /usr/local/aws-cli', { requiresRoot: true });
    } else {
      await $.spawnSafe(`rm ${shellArg(installLocation)}`, { requiresRoot: true });
      await $.spawnSafe(`rm ${shellArg(`${installLocation}_completer`)}`, { requiresRoot: true });

      // Remove the install directory (always /usr/local/aws-cli for the standalone installer)
      await $.spawnSafe('rm -rf /usr/local/aws-cli', { requiresRoot: true });
    }
  }

  private async findInstallLocation(): Promise<null | string> {
    const $ = getPty();
    const query = await $.spawnSafe('which aws', { interactive: true });
    if (query.status === SpawnStatus.ERROR) {
      return null;
    }

    return query.data;
  }
}
