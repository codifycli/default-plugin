import {
  ApplyNotes,
  CodifyCliSender,
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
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
import { hermesHome } from './hermes-files.js';
import { HermesConfigParameter, HermesEnvParameter, HermesMcpServersParameter, RESERVED_CONFIG_KEYS } from './parameters.js';

const INSTALL_SCRIPT_URL = 'https://hermes-agent.nousresearch.com/install.sh';

const mcpServerSchema = z
  .looseObject({
    name: z.string().describe('Name of the server, its key under mcp_servers (e.g. "github").'),
    command: z.string().optional().describe('Executable that starts a local (stdio) server, e.g. "npx". Set either command or url.'),
    args: z.array(z.string()).optional().describe('Arguments for the command, e.g. ["-y", "@modelcontextprotocol/server-github"].'),
    env: z.record(z.string(), z.string()).optional().describe('Environment variables passed to the server process, e.g. { "GITHUB_PERSONAL_ACCESS_TOKEN": "..." }.'),
    cwd: z.string().optional().describe('Working directory of the server process.'),
    url: z.string().optional().describe('Endpoint of a remote (HTTP) server, e.g. "https://mcp.linear.app/mcp". Set either url or command.'),
    headers: z.record(z.string(), z.string()).optional().describe('HTTP headers sent to a remote server, e.g. an Authorization header.'),
    timeout: z.number().optional().describe('Seconds a tool call may take (Hermes default: 120).'),
    connect_timeout: z.number().optional().describe('Seconds to wait for the first connection (Hermes default: 60).'),
    enabled: z.boolean().optional().describe('Set to false to keep the server in the config without connecting to it.'),
    tools: z.looseObject({
      include: z.array(z.string()).optional().describe('Only register these tools of the server.'),
      exclude: z.array(z.string()).optional().describe('Register every tool of the server except these.'),
    }).optional().describe('Which tools of the server Hermes registers.'),
  })
  .refine((server) => (server.command === undefined) !== (server.url === undefined), {
    message: 'An MCP server needs either "command" (a local server) or "url" (a remote server), not both.',
  })
  .describe('An MCP server. Other keys from the Hermes MCP docs (lazy, sampling, client_cert...) are written as they are. Set either command or url.');

const configSchema = z
  .looseObject({
    model: z.looseObject({
      provider: z.string().optional().describe('Where requests go: "auto" (detect from the keys in .env), "openrouter", "anthropic", "nous", "gemini", "lmstudio", "custom"...'),
      default: z.string().optional().describe('Model used when none is given, e.g. "anthropic/claude-opus-4.6" on OpenRouter.'),
      base_url: z.string().optional().describe('Endpoint of an OpenAI compatible server (provider "custom"), e.g. "http://127.0.0.1:11434/v1" for Ollama.'),
    }).optional().describe('The default model and provider. The whole section is replaced, so list every key you need.'),
    timezone: z.string().optional().describe('IANA timezone for scheduled tasks and timestamps, e.g. "Europe/London". Empty uses the computer\'s.'),
    approvals: z.looseObject({
      mode: z.enum(['smart', 'manual', 'off']).optional().describe('"smart" (default) lets a second model approve low risk commands, "manual" asks before every flagged command, "off" never asks.'),
      deny: z.array(z.string()).optional().describe('Command patterns that are always blocked, e.g. ["git push --force*"].'),
    }).optional().describe('When Hermes asks before running a risky terminal command.'),
    terminal: z.looseObject({
      backend: z.string().optional().describe('Where commands run: "local" (default), "docker", "ssh", "modal", "daytona" or "singularity".'),
    }).optional().describe('Where the agent runs terminal commands.'),
  })
  .refine((config) => RESERVED_CONFIG_KEYS.every((key) => !(key in config)), {
    message: 'Declare MCP servers in mcpServers, not config.mcp_servers. _config_version is managed by Hermes.',
  })
  .describe('Keys to set in ~/.hermes/config.yaml, like model, timezone, approvals and terminal. Each key you declare is replaced as a whole; the others stay. MCP servers go in mcpServers.');

const schema = z
  .object({
    config: configSchema.optional(),
    mcpServers: z
      .array(mcpServerSchema)
      .optional()
      .describe('MCP servers that give the agent more tools, written under mcp_servers in ~/.hermes/config.yaml.'),
    env: z
      .record(z.string(), z.string())
      .optional()
      .describe('Variables written to ~/.hermes/.env: provider API keys and bot tokens, e.g. { "OPENROUTER_API_KEY": "${{ secrets.user.OPENROUTER_API_KEY }}" }.'),
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/hermes-agent/README.md' })
  .describe('Installs Hermes Agent, the open source AI agent from Nous Research, and manages its config.yaml, MCP servers and API keys.');

export type HermesAgentConfig = z.infer<typeof schema>;

const defaultConfig: Partial<HermesAgentConfig> = {
  config: {
    model: { provider: 'auto' },
  },
  mcpServers: [],
};

const exampleOpenRouter: ExampleConfig = {
  title: 'Hermes Agent on OpenRouter',
  description: 'Install Hermes Agent with a Claude model through OpenRouter, your timezone and the GitHub MCP server.',
  configs: [
    {
      type: 'hermes-agent',
      config: {
        model: { provider: 'openrouter', default: 'anthropic/claude-opus-4.6' },
        timezone: 'America/New_York',
        approvals: { mode: 'smart' },
      },
      mcpServers: [
        {
          name: 'github',
          command: 'npx',
          args: ['-y', '@modelcontextprotocol/server-github'],
          env: { GITHUB_PERSONAL_ACCESS_TOKEN: '<Replace me here!>' },
        },
      ],
      env: {
        OPENROUTER_API_KEY: '<Replace me here!>',
      },
    },
  ],
};

const exampleLocalModel: ExampleConfig = {
  title: 'Hermes Agent with a local model',
  description: 'Run Hermes Agent against a model served by Ollama on your own computer, with no API key.',
  configs: [
    { type: 'ollama', models: ['qwen3:8b'] },
    {
      type: 'hermes-agent',
      config: {
        model: { provider: 'custom', default: 'qwen3:8b', base_url: 'http://127.0.0.1:11434/v1' },
      },
      dependsOn: ['ollama'],
    },
  ],
};

export class HermesAgentResource extends Resource<HermesAgentConfig> {
  getSettings(): ResourceSettings<HermesAgentConfig> {
    return {
      id: 'hermes-agent',
      operatingSystems: [OS.Darwin, OS.Linux],
      // The installer clones the Hermes repository with git and downloads with curl
      requires: { macOS: ['xcode-tools'], linux: ['curl', 'git'] },
      schema,
      parameterSettings: {
        config: { stateful: new HermesConfigParameter(), order: 1, primary: true },
        mcpServers: { stateful: new HermesMcpServersParameter(), order: 2, primary: true },
        env: { stateful: new HermesEnvParameter(), order: 3 },
        'env.*': { isSensitive: true },
        'mcpServers[*].env.*': { isSensitive: true },
        'mcpServers[*].headers.*': { isSensitive: true },
      },
      destroy: {
        // Take the declared keys, servers and API keys out of ~/.hermes, which the uninstall keeps
        removeStatefulParametersFirst: true,
      },
      registry: {
        category: ResourceCategory.AI_TOOLS,
        keywords: ['nous', 'nousresearch', 'agent', 'assistant', 'mcp', 'telegram', 'discord'],
        homepage: 'https://hermesagent.com',
        alternatives: ['openclaw'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleOpenRouter,
          example2: exampleLocalModel,
        },
      },
    };
  }

  async refresh(): Promise<Partial<HermesAgentConfig> | null> {
    const $ = getPty();
    const { status } = await $.spawnSafe('command -v hermes');
    if (status === SpawnStatus.SUCCESS) {
      return {};
    }

    // Installed, but the shell hasn't picked up ~/.local/bin yet
    return await fileExists(hermesBin()) ? {} : null;
  }

  async create(_plan: CreatePlan<HermesAgentConfig>): Promise<void> {
    // --non-interactive skips `hermes setup` (API keys, chat apps); the gateway service is set up with `hermes gateway`
    await runInstallScript(INSTALL_SCRIPT_URL, {
      shell: 'bash',
      args: ['--non-interactive', '--no-gateway-service'],
      interactive: true,
    });

    // So the parameters applied next (and later resources) find `hermes`
    process.env.PATH = `${path.dirname(hermesBin())}:${process.env.PATH ?? ''}`;
    CodifyCliSender.sendApplyNote(ApplyNotes.NEW_SHELL_REQUIRED, 'hermes-agent');
  }

  async destroy(_plan: DestroyPlan<HermesAgentConfig>): Promise<void> {
    const $ = getPty();
    const hermes = await fileExists(hermesBin()) ? hermesBin() : 'hermes';

    // Stops the gateway, removes the code, the `hermes` command and its PATH line. --yes keeps ~/.hermes (sessions,
    // memories, skills) and doesn't prompt.
    const { status } = await $.spawnSafe(`${hermes} uninstall --yes`, { interactive: true });
    if (status === SpawnStatus.ERROR) {
      // An install the uninstaller can't handle: remove what install.sh put down
      await fs.rm(path.join(hermesHome(), 'hermes-agent'), { recursive: true, force: true });
      await fs.rm(hermesBin(), { force: true });
    }

    Utils.log(`Kept ${hermesHome()} (sessions, memories and skills). Delete it to remove everything.`);
  }
}

function hermesBin(): string {
  return path.join(os.homedir(), '.local', 'bin', 'hermes');
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}
