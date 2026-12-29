import { CreatePlan, DestroyPlan, ExampleConfig, ModifyPlan, ParameterChange, Resource, ResourceSettings, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import path from 'node:path';

import { FileUtils } from '../../utils/file-utils.js';

const schema = z.object({
    path: z.string().describe('Where to create the file.'),
    contents: z.string().describe('Contents of the file.'),
    onlyCreate: z
      .boolean()
      .describe('Only create the file when it\'s missing, and ignore later changes to its contents. Use it for files you or a tool will edit.')
      .optional()
  })    

type FileConfig = z.infer<typeof schema>;

const defaultConfig: Partial<FileConfig> = {
  path: '<Replace me here!>',
  contents: '',
}

const exampleDotfile: ExampleConfig = {
  title: 'Manage a dotfile with declarative contents',
  description: 'Create and keep a configuration file in sync with the exact contents specified. Useful for dotfiles like .curlrc or .wgetrc.',
  configs: [{
    type: 'file',
    path: '~/.curlrc',
    contents: '--silent\n--location\n--retry 3\n',
  }]
}

const exampleOnlyCreate: ExampleConfig = {
  title: 'Bootstrap a file only if it does not exist',
  description: 'Write an initial .env file on first run without overwriting any local edits made afterwards.',
  configs: [{
    type: 'file',
    path: '~/.config/myapp/.env',
    contents: 'API_URL=https://api.example.com\nDEBUG=false\n',
    onlyCreate: true,
  }]
}

export class FileResource extends Resource<FileConfig> {
  getSettings(): ResourceSettings<FileConfig> {
    return {
      id: 'file',
      description: 'Creates a file with the contents you give it and rewrites it when it changes, or only creates it when it\'s missing.',
      operatingSystems: [OS.Darwin, OS.Linux, OS.Windows],
      schema,
      parameterSettings: {
        path: { type: 'file' },
        contents: { canModify: true },
        onlyCreate: { type: 'boolean', setting: true },
      },
      allowMultiple: {
        identifyingParameters: ['path']
      },
      refreshInput: {
        requiredParameters: ['path'],
      },
      registry: {
        category: ResourceCategory.SHELL_FILES,
        keywords: ['dotfiles', 'config'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleDotfile,
          example2: exampleOnlyCreate,
        },
      },
    }
  }

  async refresh(parameters: Partial<FileConfig>): Promise<Partial<FileConfig> | Partial<FileConfig>[] | null> {
    const filePath  = parameters.path!;

    if (!(await FileUtils.exists(filePath))) {
      return null;
    }

    const isFile = (await fs.lstat(filePath)).isFile()
    if (!isFile) {
      throw new Error(`A directory exists at ${filePath}`)
    }

    // If we only care that the contents of the file is created then there's no point checking the contents
    const { onlyCreate } = parameters;
    if (onlyCreate) {
      return parameters;
    }

    const contents = (await fs.readFile(filePath)).toString('utf8');
    return {
      path: parameters.path,
      contents,
      onlyCreate,
    }
  }

  async create(plan: CreatePlan<FileConfig>): Promise<void> {
    const { contents, path: filePath } = plan.desiredConfig;

    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, contents, 'utf8');
  }

  async modify(pc: ParameterChange<FileConfig>, plan: ModifyPlan<FileConfig>): Promise<void> {
    const filePath = path.resolve(plan.desiredConfig.path!);
    const { contents } = plan.desiredConfig;

    await fs.writeFile(filePath, contents, 'utf8');
  }

  async destroy(plan: DestroyPlan<FileConfig>): Promise<void> {
    await fs.rm(path.resolve(plan.currentConfig.path));
  }
}
