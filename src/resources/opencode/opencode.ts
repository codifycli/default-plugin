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
import os from 'node:os';
import path from 'node:path';

import { runInstallScript } from '../../utils/download.js';
import { OpenCodeConfigParameter } from './opencode-config.js';

const INSTALL_SCRIPT_URL = 'https://opencode.ai/install';

const configSchema = z
  .looseObject({
    model: z.string().optional().describe('Default model as provider/model, e.g. "anthropic/claude-sonnet-5-5" or "ollama/qwen3:8b".'),
    default_agent: z.string().optional().describe('Agent a new session starts with: "build" (default, edits files) or "plan" (reads and plans only).'),
    instructions: z.array(z.string()).optional().describe('Extra instruction files read in every project, next to AGENTS.md, e.g. ["CONTRIBUTING.md"].'),
    update: z.enum(['auto', 'notify', 'disable']).optional().describe('What OpenCode does when a new version is out: "notify" (default), "auto" installs it, "disable" never checks.'),
    providers: z.record(z.string(), z.unknown()).optional().describe('Provider settings, e.g. { "ollama": { "settings": { "baseURL": "http://gpu-box:11434/v1" } } } for an Ollama on another computer.'),
    mcp: z.record(z.string(), z.unknown()).optional().describe('MCP servers that give the agent more tools, e.g. { "servers": { "playwright": { "type": "local", "command": ["npx", "@playwright/mcp"] } } }.'),
  })
  .describe('Keys to set in ~/.config/opencode/opencode.json, like model, default_agent, providers and mcp. Each key you declare is replaced as a whole; the others stay.');

const schema = z
  .object({
    config: configSchema.optional(),
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/opencode/README.md' })
  .describe('Installs OpenCode, the open source AI coding agent for the terminal that works with any model (Claude, GPT, Gemini or a local model in Ollama), and manages its opencode.json.');

export type OpenCodeConfig = z.infer<typeof schema>;

const defaultConfig: Partial<OpenCodeConfig> = {
  config: {},
};

const exampleHosted: ExampleConfig = {
  title: 'OpenCode with a default model',
  description: 'Install OpenCode, start every session on Claude Sonnet in plan mode, and read CONTRIBUTING.md in every project.',
  configs: [
    {
      type: 'opencode',
      config: {
        model: 'anthropic/claude-sonnet-5-5',
        default_agent: 'plan',
        instructions: ['CONTRIBUTING.md'],
      },
    },
  ],
};

const exampleLocal: ExampleConfig = {
  title: 'OpenCode on a local model',
  description: 'Run OpenCode on Qwen3 8B in Ollama on your own computer, with no API key and a 32K context so the agent can use its tools.',
  configs: [
    {
      type: 'ollama',
      // Agents need room for their tools: Ollama's default context (4,096 tokens on most computers) is too short
      huggingfaceModels: [{ repo: 'Qwen/Qwen3-8B-GGUF', name: 'qwen3-coding', contextLength: 32768 }],
    },
    {
      type: 'opencode',
      config: { model: 'ollama/qwen3-coding' },
      dependsOn: ['ollama'],
    },
  ],
};

export class OpenCodeResource extends Resource<OpenCodeConfig> {
  getSettings(): ResourceSettings<OpenCodeConfig> {
    return {
      id: 'opencode',
      operatingSystems: [OS.Darwin, OS.Linux],
      requires: { macOS: ['homebrew'], linux: ['curl'] },
      schema,
      parameterSettings: {
        config: { stateful: new OpenCodeConfigParameter(), order: 1, primary: true },
      },
      destroy: {
        // Take the declared keys out of opencode.json, which the uninstall keeps
        removeStatefulParametersFirst: true,
      },
      registry: {
        category: ResourceCategory.AI_TOOLS,
        keywords: ['agent', 'coding-agent', 'sst', 'anomaly', 'ollama', 'lm-studio', 'mcp', 'tui'],
        homepage: 'https://opencode.ai',
        alternatives: ['claude-code', 'codex'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleHosted,
          example2: exampleLocal,
        },
      },
    };
  }

  async refresh(): Promise<Partial<OpenCodeConfig> | null> {
    const { status } = await getPty().spawnSafe('command -v opencode');
    if (status === SpawnStatus.SUCCESS) return {};

    // Installed by the script, but the shell hasn't picked up ~/.opencode/bin yet
    return await fileExists(scriptBinary()) ? {} : null;
  }

  async create(_plan: CreatePlan<OpenCodeConfig>): Promise<void> {
    if (Utils.isMacOS()) {
      await Utils.installViaPkgMgr('opencode', undefined, PackageManager.BREW);
      return;
    }

    // The script puts the binary in ~/.opencode/bin. Codify adds that folder to PATH itself, so it can take it out again.
    await runInstallScript(INSTALL_SCRIPT_URL, { shell: 'bash', args: ['--no-modify-path'], interactive: true });
    await FileUtils.addPathToShellRc(path.dirname(scriptBinary()), false);
    process.env.PATH = `${path.dirname(scriptBinary())}:${process.env.PATH ?? ''}`;
    CodifyCliSender.sendApplyNote(ApplyNotes.NEW_SHELL_REQUIRED, 'opencode');
  }

  async destroy(_plan: DestroyPlan<OpenCodeConfig>): Promise<void> {
    const $ = getPty();
    const binary = await fileExists(scriptBinary()) ? scriptBinary() : 'opencode';

    // Stops the background server and clears the cache. Sessions, settings and logins stay.
    await $.spawnSafe(`${binary} uninstall --force`, { interactive: true });

    if (Utils.isMacOS() && !(await fileExists(scriptBinary()))) {
      await Utils.uninstallViaPkgMgr('opencode', undefined, PackageManager.BREW);
    } else {
      await fs.rm(path.dirname(path.dirname(scriptBinary())), { recursive: true, force: true });
      await FileUtils.removeLineFromShellRc(`export PATH="${path.dirname(scriptBinary())}:$PATH";`);
      // A PATH line the installer itself wrote, when OpenCode was installed by hand first
      await FileUtils.removeLineFromShellRc(`export PATH=${path.dirname(scriptBinary())}:$PATH`);
    }

    Utils.log('Kept ~/.config/opencode (settings) and ~/.local/share/opencode (sessions and logins). Delete them to remove everything.');
  }
}

function scriptBinary(): string {
  return path.join(os.homedir(), '.opencode', 'bin', 'opencode');
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}
