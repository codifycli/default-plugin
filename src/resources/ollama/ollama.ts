import {
  CreatePlan,
  ExampleConfig,
  FileUtils,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  PackageManager,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { HuggingfaceModelsParameter, huggingfaceModelSchema } from './huggingface-models-parameter.js';
import { ModelsParameter } from './models-parameter.js';
import { exampleHuggingfaceFinetune } from '../huggingface-cli/examples.js';
import { requiresOnMacOS } from '../../utils/requires.js';

const schema = z
  .object({
    models: z
      .array(z.string())
      .describe('Models to pull (e.g. ["llama3.2", "qwen3:8b"]). https://ollama.com/library lists them all.')
      .optional(),
    huggingfaceModels: z
      .array(huggingfaceModelSchema)
      .describe('Models to import from Hugging Face, such as fine-tunes: GGUF files, full fine-tunes in safetensors or LoRA adapters. Each is downloaded with the hf CLI (add huggingface-cli, and huggingface-cli-auth for private or gated repos) and created in Ollama under its name.')
      .optional(),
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/ollama/README.md' })
  .describe('Installs Ollama, which runs large language models like Llama, Mistral and Qwen on your machine, pulls the models you list and imports models and fine-tunes from Hugging Face.');

export type OllamaConfig = z.infer<typeof schema>;

const defaultConfig: Partial<OllamaConfig> = {
  models: [],
  huggingfaceModels: [],
}

const exampleBasic: ExampleConfig = {
  title: 'Install Ollama with a model',
  description: 'Install the Ollama runtime and pull a model to run locally.',
  configs: [{
    type: 'ollama',
    models: ['llama3.2'],
  }]
}

export class OllamaResource extends Resource<OllamaConfig> {
  getSettings(): ResourceSettings<OllamaConfig> {
    return {
      id: 'ollama',
      requires: requiresOnMacOS('homebrew'),
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      // The hf CLI and its login are needed before huggingfaceModels are imported, uv for the llama.cpp conversion.
      dependencies: ['homebrew', 'huggingface-cli', 'huggingface-cli-auth', 'uv'],
      parameterSettings: {
        models: { stateful: new ModelsParameter(), primary: true, destroyItems: true },
        huggingfaceModels: { stateful: new HuggingfaceModelsParameter(), primary: true, destroyItems: true },
      },
      registry: {
        category: ResourceCategory.AI_TOOLS,
        keywords: ['llm', 'local-models', 'llama', 'huggingface', 'fine-tune', 'gguf'],
        homepage: 'https://ollama.com',
        defaultConfig,
        exampleConfigs: {
          example1: exampleBasic,
          example2: exampleHuggingfaceFinetune,
        },
      },
    };
  }

  async refresh(_parameters: Partial<OllamaConfig>): Promise<Partial<OllamaConfig> | null> {
    const $ = getPty();

    const { status } = await $.spawnSafe('which ollama');
    if (status !== SpawnStatus.SUCCESS) {
      return null;
    }

    return {};
  }

  async create(plan: CreatePlan<OllamaConfig>): Promise<void> {
    if (Utils.isMacOS()) {
      await this.installOnMacOs();
    } else {
      await this.installOnLinux();
    }
  }

  async destroy(): Promise<void> {
    if (Utils.isMacOS()) {
      await this.uninstallOnMacOs();
    } else {
      await this.uninstallOnLinux();
    }
  }

  // ── macOS ──────────────────────────────────────────────────────────────────

  private async installOnMacOs(): Promise<void> {
    const $ = getPty();

    if (!(await Utils.isHomebrewInstalled())) {
      throw new Error(
        'Homebrew is not installed. Please install Homebrew before installing Ollama.'
      );
    }

    await Utils.installViaPkgMgr('ollama', undefined, PackageManager.BREW);

    // Start the Ollama server as a background service
    await $.spawn('brew services start ollama', { interactive: true });
  }

  private async uninstallOnMacOs(): Promise<void> {
    const $ = getPty();

    // Stop the service before removing the binary
    await $.spawnSafe('brew services stop ollama');

    if (await Utils.isHomebrewInstalled()) {
      await Utils.uninstallViaPkgMgr('ollama', undefined, PackageManager.BREW);
    }
  }

  // ── Linux ──────────────────────────────────────────────────────────────────

  private async installOnLinux(): Promise<void> {
    const $ = getPty();

    const curlCheck = await $.spawnSafe('which curl');
    if (curlCheck.status === SpawnStatus.ERROR) {
      await Utils.installViaPkgMgr('curl');
    }

    // The official install script installs the binary, creates the `ollama`
    // system user, and registers + starts a systemd service automatically.
    await $.spawn(
      'bash -c "curl -fsSL https://ollama.com/install.sh | sh"',
      { interactive: true, requiresRoot: true }
    );
  }

  private async uninstallOnLinux(): Promise<void> {
    const $ = getPty();

    await $.spawnSafe('systemctl stop ollama', { requiresRoot: true });
    await $.spawnSafe('systemctl disable ollama', { requiresRoot: true });
    await $.spawnSafe('rm -f /etc/systemd/system/ollama.service', { requiresRoot: true });
    await $.spawnSafe('rm -f /usr/local/bin/ollama', { requiresRoot: true });

    // Remove model data and configuration
    await $.spawnSafe('rm -rf /usr/share/ollama', { requiresRoot: true });
    await $.spawnSafe('userdel ollama', { requiresRoot: true });
    await $.spawnSafe('groupdel ollama', { requiresRoot: true });
  }
}
