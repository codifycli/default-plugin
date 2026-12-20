import {
  ApplyNotes,
  CodifyCliSender,
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  FileUtils,
  Resource,
  ResourceSettings,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import path from 'node:path';

import { runInstallScript } from '../../utils/download.js';
import { shellArg } from '../../utils/shell-escape.js';
import { llmsterDir, lmsBinary } from './lms.js';
import { LmStudioAppParameter, LmStudioModelsParameter } from './parameters.js';

const INSTALL_SCRIPT_URL = 'https://lmstudio.ai/install.sh';

const schema = z
  .object({
    models: z
      .array(z.string())
      .optional()
      .describe('Models to download with `lms get`, by their LM Studio name (e.g. ["qwen/qwen3-8b", "openai/gpt-oss-20b"]). Add @ and a quantization for a specific file (e.g. "qwen/qwen3-8b@q8_0"). https://lmstudio.ai/models lists them.'),
    app: z
      .boolean()
      .optional()
      .describe('Also install the LM Studio desktop app (macOS on Apple Silicon), to browse, download and chat with models in a window.'),
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/lm-studio/README.md' })
  .describe('Installs LM Studio, which runs large language models like Qwen, Llama and gpt-oss on your computer with an OpenAI compatible server, downloads the models you list and adds the desktop app on macOS.');

export type LmStudioConfig = z.infer<typeof schema>;

const defaultConfig: Partial<LmStudioConfig> = {
  models: [],
};

const exampleModels: ExampleConfig = {
  title: 'LM Studio with two models',
  description: 'Install LM Studio and download Qwen3 8B for chat and coding and gpt-oss 20B for harder questions.',
  configs: [
    { type: 'lm-studio', models: ['qwen/qwen3-8b', 'openai/gpt-oss-20b'] },
  ],
};

const exampleApp: ExampleConfig = {
  title: 'LM Studio desktop app on a Mac',
  description: 'Install the LM Studio app and its command line on an Apple Silicon Mac, with a small model to start with.',
  configs: [
    { type: 'lm-studio', app: true, models: ['qwen/qwen3-4b'], os: ['macOS'] },
  ],
};

export class LmStudioResource extends Resource<LmStudioConfig> {
  getSettings(): ResourceSettings<LmStudioConfig> {
    return {
      id: 'lm-studio',
      operatingSystems: [OS.Darwin, OS.Linux],
      // The installer downloads with curl; the desktop app comes from Homebrew
      requires: { macOS: ['homebrew'], linux: ['curl'] },
      schema,
      parameterSettings: {
        app: { stateful: new LmStudioAppParameter(), order: 1 },
        models: { stateful: new LmStudioModelsParameter(), order: 2, primary: true },
      },
      destroy: {
        // Uninstalls the desktop app when the config installed it
        removeStatefulParametersFirst: true,
      },
      registry: {
        category: ResourceCategory.AI_TOOLS,
        keywords: ['lmstudio', 'lms', 'llmster', 'llm', 'local-ai', 'gguf', 'mlx', 'openai-compatible'],
        homepage: 'https://lmstudio.ai',
        alternatives: ['ollama'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleModels,
          example2: exampleApp,
        },
      },
    };
  }

  async refresh(): Promise<Partial<LmStudioConfig> | null> {
    try {
      await fs.access(lmsBinary());
      return {};
    } catch {
      return null;
    }
  }

  async create(_plan: CreatePlan<LmStudioConfig>): Promise<void> {
    // Installs llmster (LM Studio without the window) and `lms` in ~/.lmstudio. Codify adds the PATH line itself, so it
    // can take it out again.
    await runInstallScript(INSTALL_SCRIPT_URL, { shell: 'bash', args: ['--no-modify-path', '--quiet'], interactive: true });
    await FileUtils.addPathToShellRc(path.dirname(lmsBinary()), false);
    process.env.PATH = `${path.dirname(lmsBinary())}:${process.env.PATH ?? ''}`;
    CodifyCliSender.sendApplyNote(ApplyNotes.NEW_SHELL_REQUIRED, 'lm-studio');
  }

  async destroy(_plan: DestroyPlan<LmStudioConfig>): Promise<void> {
    await getPty().spawnSafe(`${shellArg(lmsBinary())} daemon down`, { interactive: true });
    await fs.rm(llmsterDir(), { recursive: true, force: true });
    await fs.rm(path.dirname(lmsBinary()), { recursive: true, force: true });
    await FileUtils.removeLineFromShellRc(`export PATH="${path.dirname(lmsBinary())}:$PATH";`);

    Utils.log('Kept your models and settings in ~/.lmstudio. Delete it to remove everything.');
  }
}
