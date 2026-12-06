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

import { ModelsParameter } from './models-parameter.js';
import { requiresOnMacOS } from '../../utils/requires.js';

const schema = z
  .object({
    models: z
      .array(z.string())
      .describe('Models to pull (e.g. ["llama3.2", "qwen3:8b"]). https://ollama.com/library lists them all.')
      .optional(),
  })
  
  .describe('Installs Ollama, which runs large language models like Llama, Mistral and Qwen on your machine, and pulls the models you list.');

export type OllamaConfig = z.infer<typeof schema>;

const defaultConfig: Partial<OllamaConfig> = {
  models: [],
}

const exampleBasic: ExampleConfig = {
  title: 'Install Ollama with a model',
  description: 'Install the Ollama runtime and pull a model to run locally.',
  configs: [{
    type: 'ollama',
    models: ['llama3.2'],
  }]
}

const exampleMultiModel: ExampleConfig = {
  title: 'Install Ollama with multiple models',
  description: 'Install Ollama and pull several models for local use, including a coding-focused and a general-purpose model.',
  configs: [{
    type: 'ollama',
    models: ['llama3.2', 'mistral', 'qwen2.5-coder'],
  }]
}

export class OllamaResource extends Resource<OllamaConfig> {
  getSettings(): ResourceSettings<OllamaConfig> {
    return {
      id: 'ollama',
      category: ResourceCategory.AI_TOOLS,
      keywords: ['llm', 'local-models', 'llama'],
      homepage: 'https://ollama.com',
      requires: requiresOnMacOS('homebrew'),
      defaultConfig,
      exampleConfigs: {
        example1: exampleBasic,
        example2: exampleMultiModel,
      },
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      dependencies: ['homebrew'],
      primaryParameters: ['models'],
      importAndDestroy: { destroyItemParameters: ['models'] },
      parameterSettings: {
        models: { stateful: new ModelsParameter() },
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
