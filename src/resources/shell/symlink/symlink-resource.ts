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
import fs from 'node:fs/promises';
import path from 'node:path';

import { createSymlink } from '../../../utils/symlink.js';

export const schema = z.object({
  path: z.string().describe('Where to create the link.'),
  source: z.string().describe('File or directory the link points to (ln -s calls it the target). Called target before Codify supported Windows: the CLI still reads target here and asks you to rename it.'),
})
  .describe('Creates a symbolic link at path that points to source, the same as ln -s source path.');

export type SymlinkConfig = z.infer<typeof schema>;

const defaultConfig: Partial<SymlinkConfig> = {
  path: '<Replace me here!>',
  source: '<Replace me here!>',
}

const exampleDotfile: ExampleConfig = {
  title: 'Symlink a dotfile from a dotfiles repo',
  description: 'Point a config file at the copy tracked in a version-controlled dotfiles repository.',
  configs: [{
    type: 'symlink',
    path: '~/.vimrc',
    source: '~/dotfiles/vimrc',
  }]
}

const exampleDirectory: ExampleConfig = {
  title: 'Symlink an application into /Applications',
  description: 'Expose an application installed in a custom location under the standard /Applications directory.',
  configs: [{
    type: 'symlink',
    path: '/Applications/MyApp.app',
    source: '~/Applications/MyApp.app',
  }]
}

export class SymlinkResource extends Resource<SymlinkConfig> {
  getSettings(): ResourceSettings<SymlinkConfig> {
    return {
      id: 'symlink',
      operatingSystems: [OS.Darwin, OS.Linux, OS.Windows],
      schema,
      parameterSettings: {
        path: { type: 'file' },
        source: { type: 'file', canModify: true },
      },
      allowMultiple: {
        identifyingParameters: ['path'],
      },
      import: {
        disabled: true,
      },
      registry: {
        category: ResourceCategory.SHELL_FILES,
        keywords: ['link', 'dotfiles'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleDotfile,
          example2: exampleDirectory,
        },
      },
    }
  }

  override async refresh(parameters: Partial<SymlinkConfig>): Promise<Partial<SymlinkConfig> | null> {
    const { path: linkPath } = parameters;
    if (!linkPath) {
      return null;
    }

    let stats;
    try {
      stats = await fs.lstat(linkPath);
    } catch {
      return null;
    }

    if (!stats.isSymbolicLink()) {
      throw new Error(`A file or directory already exists at ${linkPath} and is not a symlink. Please remove it manually and re-run Codify.`);
    }

    const source = await fs.readlink(linkPath);

    return {
      path: linkPath,
      source,
    }
  }

  override async create(plan: CreatePlan<SymlinkConfig>): Promise<void> {
    const { path: linkPath, source } = plan.desiredConfig;

    const parentDir = path.dirname(linkPath);
    await fs.mkdir(parentDir, { recursive: true });

    await createSymlink(source, linkPath);
  }

  override async modify(pc: ParameterChange<SymlinkConfig>, plan: ModifyPlan<SymlinkConfig>): Promise<void> {
    if (pc.name !== 'source') {
      return;
    }

    const { path: linkPath } = plan.currentConfig;

    await fs.unlink(linkPath);
    await createSymlink(plan.desiredConfig.source, linkPath);
  }

  override async destroy(plan: DestroyPlan<SymlinkConfig>): Promise<void> {
    const { path: linkPath } = plan.currentConfig;

    const stats = await fs.lstat(linkPath);
    if (!stats.isSymbolicLink()) {
      throw new Error(`Refusing to remove ${linkPath} because it is not a symlink. Please remove it manually and re-run Codify.`);
    }

    await fs.unlink(linkPath);
  }
}
