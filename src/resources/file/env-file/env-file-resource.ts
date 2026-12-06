import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

import { FileUtils } from '../../../utils/file-utils.js';
import {
  EnvEntry,
  extractCodifyFileInfo,
  fetchRemoteCodifyFileHash,
  isRemoteCodifyFile,
  parseEnvFile,
  serializeEnvFile,
  writeRemoteCodifyFile,
} from './env-file-utils.js';

const schema = z
  .object({
    dir: z.string().describe('Project directory to create the file in.'),
    filename: z.string().optional().describe('Name of the env file. Defaults to .env.'),
    contents: z
      .array(
        z.object({
          key: z.string().describe('Variable name, usually UPPER_SNAKE_CASE.'),
          value: z.string().describe('Variable value.'),
        }),
      )
      .optional()
      .describe('Variables to write, each with a key and a value.'),
    remoteFile: z
      .string()
      .optional()
      .describe('An env file stored on the Codify dashboard, as codify://<document id>:<file name>. Use instead of contents.'),
    hash: z.string().optional().describe('Set by Codify when remoteFile is used: hash of the remote file, used to detect changes. Leave it empty.'),
  })
  .refine((d) => !(d.contents !== undefined && d.remoteFile !== undefined), {
    message: 'Only one of contents or remoteFile may be specified.',
  });

export type EnvFileConfig = z.infer<typeof schema>;

const defaultConfig: Partial<EnvFileConfig> = {
  dir: '<Replace me here!>',
  filename: '.env',
  contents: [],
};

const exampleContents: ExampleConfig = {
  title: 'Manage a project .env file',
  description: 'Declare the key-value pairs for a project .env file so they stay consistent across machines.',
  configs: [
    {
      type: 'env-file',
      dir: '~/projects/my-app',
      contents: [
        { key: 'DATABASE_URL', value: 'postgres://localhost:5432/mydb' },
        { key: 'API_KEY', value: '<Replace me here!>' },
        { key: 'DEBUG', value: 'false' },
      ],
    },
  ],
};

const exampleRemote: ExampleConfig = {
  title: 'Sync a .env file from Codify cloud',
  description: 'Pull a .env file stored securely in Codify cloud and write it to a project directory, keeping it in sync on every apply.',
  configs: [
    {
      type: 'env-file',
      dir: '~/projects/my-app',
      filename: '.env.local',
      remoteFile: 'codify://<Replace me here!>:<Replace me here!>',
    },
  ],
};

export class EnvFileResource extends Resource<EnvFileConfig> {
  getSettings(): ResourceSettings<EnvFileConfig> {
    return {
      id: 'env-file',
      description: 'Creates a .env file (KEY=value lines) in a project directory and keeps its variables in sync.',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        dir: { type: 'directory' },
        filename: { default: '.env' },
        contents: { canModify: true, primary: true },
        'contents[*].value': { isSensitive: true },
        remoteFile: { type: 'string', canModify: true },
        hash: { type: 'string', canModify: true },
      },
      allowMultiple: {
        identifyingParameters: ['dir', 'filename'],
      },
      isSensitive: true,
      transformation: {
        to: async (input: Partial<EnvFileConfig>) => {
          if (input.remoteFile && isRemoteCodifyFile(input.remoteFile)) {
            const { documentId, fileId } = extractCodifyFileInfo(input.remoteFile);
            const hash = await fetchRemoteCodifyFileHash(documentId, fileId);
            return { ...input, hash: hash ?? undefined };
          }
          return input;
        },
        from: async (input: Partial<EnvFileConfig>) => input,
      },
      registry: {
        category: ResourceCategory.SHELL_FILES,
        keywords: ['dotenv', 'secrets'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleContents,
          example2: exampleRemote,
        },
      },
    };
  }

  async refresh(parameters: Partial<EnvFileConfig>): Promise<Partial<EnvFileConfig> | null> {
    const filePath = this.resolveFilePath(parameters.dir!, parameters.filename);

    if (!(await FileUtils.fileExists(filePath))) {
      return null;
    }

    const content = await fs.readFile(filePath, 'utf8');

    if (parameters.remoteFile) {
      const hash = createHash('md5').update(content).digest('hex');
      return { dir: parameters.dir, filename: parameters.filename, remoteFile: parameters.remoteFile, hash };
    }

    const contents = parseEnvFile(content);
    return { dir: parameters.dir, filename: parameters.filename, contents };
  }

  async create(plan: CreatePlan<EnvFileConfig>): Promise<void> {
    const { dir, filename, contents, remoteFile } = plan.desiredConfig;
    const resolvedDir = path.resolve(dir);
    const filePath = path.join(resolvedDir, filename ?? '.env');

    if (!(await FileUtils.dirExists(resolvedDir))) {
      await fs.mkdir(resolvedDir, { recursive: true });
    }

    if (remoteFile) {
      const { documentId, fileId } = extractCodifyFileInfo(remoteFile);
      await writeRemoteCodifyFile(documentId, fileId, filePath);
    } else {
      await fs.writeFile(filePath, serializeEnvFile(contents ?? []), 'utf8');
    }
  }

  async modify(pc: ParameterChange<EnvFileConfig>, plan: ModifyPlan<EnvFileConfig>): Promise<void> {
    return this.create(plan as unknown as CreatePlan<EnvFileConfig>);
  }

  async destroy(plan: DestroyPlan<EnvFileConfig>): Promise<void> {
    const filePath = this.resolveFilePath(plan.currentConfig.dir, plan.currentConfig.filename);
    await fs.rm(filePath);
  }

  private resolveFilePath(dir: string, filename?: string): string {
    return path.join(path.resolve(dir), filename ?? '.env');
  }
}
