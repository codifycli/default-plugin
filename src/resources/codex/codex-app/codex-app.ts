import {
  ExampleConfig,
  PackageManager,
  Resource,
  ResourceSettings,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory, StringIndexedObject } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import { requiresOnMacOS } from '../../../utils/requires.js';

const CODEX_APP_PATH = '/Applications/Codex.app';

const schema = z
  .object({})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/codex/codex-app/README.md' })
  .describe('Installs the Codex desktop app, OpenAI\'s app for running Codex agents across your projects. macOS only.');

export type CodexAppConfig = z.infer<typeof schema> & StringIndexedObject;

const exampleBasic: ExampleConfig = {
  title: 'Install the Codex desktop app',
  description: 'Install the Codex desktop app (the "Codex command center") via Homebrew cask.',
  configs: [
    {
      type: 'codex-app',
      os: ['macOS'],
    },
  ],
};

export class CodexAppResource extends Resource<CodexAppConfig> {
  getSettings(): ResourceSettings<CodexAppConfig> {
    return {
      id: 'codex-app',
      requires: requiresOnMacOS('homebrew'),
      operatingSystems: [OS.Darwin],
      schema,
      registry: {
        category: ResourceCategory.AI_TOOLS,
        keywords: ['openai', 'agent', 'desktop'],
        homepage: 'https://developers.openai.com/codex/app',
        exampleConfigs: {
          example1: exampleBasic,
        },
      },
    };
  }

  async refresh(): Promise<Partial<CodexAppConfig> | null> {
    try {
      await fs.access(CODEX_APP_PATH);
    } catch {
      return null;
    }

    return {};
  }

  async create(): Promise<void> {
    await Utils.installViaPkgMgr('codex-app', { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW);
  }

  async destroy(): Promise<void> {
    try {
      await Utils.uninstallViaPkgMgr('codex-app', { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW);
    } catch {
      // Homebrew is gone: remove the app directly below
    }

    await getPty().spawnSafe(`rm -rf "${CODEX_APP_PATH}"`);
  }
}
