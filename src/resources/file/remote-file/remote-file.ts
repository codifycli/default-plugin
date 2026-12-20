import {
  CodifyCliSender,
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  ParameterChange,
  RefreshContext,
  Resource,
  ResourceSettings,
  getPty, z, Utils } from '@codifycli/plugin-core';
import { OS, ResourceCategory, ResourceConfig } from '@codifycli/schemas';
import { createHash } from 'node:crypto';
import * as fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { finished } from 'node:stream/promises';
import trash from 'trash';

import { recycleFileCommand } from '../../../utils/windows-paths.js';

import { FileUtils } from '../../../utils/file-utils.js';

export const schema = z.object({
  path: z.string().describe('Local path to save the file to.'),
  remote: z.string().describe('The file on the Codify dashboard, as codify://<document id>:<file name>. Copy it from the dashboard after uploading the file.'),
  hash: z.string().optional().describe('Set by Codify: the MD5 hash of the file, used to detect changes. Leave it empty.'),
  onlyCreate: z.boolean().optional().describe('Only download the file when it\'s missing, and ignore later changes on either side. Refresh and import don\'t upload it either.'),
})
  .describe('Downloads a file stored on the Codify dashboard (for example a .env file) to a local path and keeps the two in sync: apply downloads changes, refresh and import upload local ones.');

export type FileConfig = z.infer<typeof schema>;

const defaultConfig: Partial<FileConfig> = {
  path: '<Replace me here!>',
  remote: '<Replace me here!>',
}

const exampleSync: ExampleConfig = {
  title: 'Sync a dotfile from Codify cloud',
  description: 'Pull a remote file stored in Codify cloud and write it to a local path, keeping it in sync on every apply.',
  configs: [{
    type: 'remote-file',
    path: '~/.zshrc',
    remote: 'codify://<Replace me here!>:<Replace me here!>',
  }]
}

const exampleOnlyCreate: ExampleConfig = {
  title: 'Bootstrap a config file from Codify cloud without overwriting',
  description: 'Write the file on the first apply only. Later applies skip it, so your local edits are kept.',
  configs: [{
    type: 'remote-file',
    path: '~/.config/myapp/settings.json',
    remote: 'codify://<Replace me here!>:<Replace me here!>',
    onlyCreate: true,
  }]
}

export class RemoteFileResource extends Resource<FileConfig> {
  getSettings(): ResourceSettings<FileConfig> {
    return {
      id: 'remote-file',
      operatingSystems: [OS.Darwin, OS.Linux, OS.Windows],
      allowMultiple: true,
      schema,
      parameterSettings: {
        path: { type: 'file' },
        remote: { type: 'string', canModify: true },
        onlyCreate: { type: 'boolean', setting: true, default: false },
        hash: { type: 'string', canModify: true },
      },
      transformation: {
        to: async (input: Partial<FileConfig>) => {
          if (this.isRemoteCodifyFile(input.remote!)) {
            return this.getRemoteCodifyFileConfig(input)
          }

          return input;
        },
        from: async (input: Partial<FileConfig>) => input,
      },
      registry: {
        category: ResourceCategory.SHELL_FILES,
        keywords: ['download', 'dotfiles'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleSync,
          example2: exampleOnlyCreate,
        },
      },
    }
  }

  async refresh(parameters: Partial<FileConfig>, context: RefreshContext<FileConfig>): Promise<Partial<FileConfig> | null> {
    if (!parameters.path) {
      throw new Error('Path must be specified');
    }

    if (!(await FileUtils.exists(parameters.path))) {
      return null;
    }

    const current = await fs.readFile(parameters.path, 'utf8');
    const currentHash = createHash('md5').update(current).digest('hex');

    return {
      ...parameters,
      hash: parameters.onlyCreate ? parameters.hash : currentHash,
    }
  }

  async create(plan: CreatePlan<FileConfig>): Promise<void> {
    return this.updateCodifyFile(plan.desiredConfig);
  }
  
  async modify(pc: ParameterChange<FileConfig>, plan: ModifyPlan<FileConfig>): Promise<void> {
    return this.updateCodifyFile(plan.desiredConfig);
  }

  async destroy(plan: DestroyPlan<FileConfig>): Promise<void> {
    if (Utils.isWindows()) {
      await getPty().spawn(recycleFileCommand(path.resolve(plan.currentConfig.path)));
      return;
    }

    return trash(plan.currentConfig.path);
  }

  private async updateCodifyFile(config: FileConfig) {
    const { path: filePath, remote } = config;
    const resolvedPath = path.resolve(filePath);

    if (!(await FileUtils.dirExists(path.dirname(resolvedPath)))) {
      await fs.mkdir(path.dirname(resolvedPath), { recursive: true });
    }

    if (this.isRemoteCodifyFile(remote!)) {
      const { documentId, fileId } = this.extractCodifyFileInfo(remote!);
      const fileStream = fsSync.createWriteStream(filePath, { flags: 'wx' });

      const credentials = await CodifyCliSender.getCodifyCliCredentials();
      const response = await fetch(`https://api.codifycli.com/v1/documents/${documentId}/file/${fileId}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${credentials}`,
        },
      });

      if (!response.ok) {
        throw new Error(`Unable to fetch file ${remote}, ${await response.text()}`);
      }

      Utils.log(`Updating file ${filePath} with contents from ${remote}`);
      await finished(Readable.fromWeb(response.body as any).pipe(fileStream));
    } else {
      Utils.log(`Updating file ${filePath} with contents`);
      await fs.writeFile(filePath, remote ?? '');
    }

  }

  private isRemoteCodifyFile(contents: string) {
    return contents?.startsWith('codify://');
  }

  private async getRemoteCodifyFileConfig(parameters: Partial<FileConfig>): Promise<Partial<FileConfig>> {
    const { documentId, fileId } = this.extractCodifyFileInfo(parameters.remote!);

    const credentials = await CodifyCliSender.getCodifyCliCredentials();
    const response = await fetch((`https://api.codifycli.com/v1/documents/${documentId}/file/${fileId}/hash`), {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${credentials}`,
      },
    });

    if (!response.ok) {
      return {
        ...parameters,
        hash: undefined,
      }
    }

    const data = await response.json();

    return {
      ...parameters,
      hash: data.hash,
    };
  }

  private extractCodifyFileInfo(url: string) {
    const regex = /codify:\/\/(.*):(.*)/

    const [, group1, group2] = regex.exec(url) ?? [];
    if (!group1 || !group2) {
      throw new Error(`Invalid codify url ${url} for file`);
    }

    return {
      documentId: group1,
      fileId: group2,
    }
  }
}
