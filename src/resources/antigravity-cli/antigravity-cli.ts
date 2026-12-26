import {
  ApplyNotes,
  CodifyCliSender,
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  FileUtils,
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
import { INSTALL_SCRIPT_URL, binaryPath, fileExists } from './antigravity-utils.js';
import { AntigravityMcpServersParameter, AntigravitySettingsParameter } from './parameters.js';

const mcpServerSchema = z
  .looseObject({
    command: z.string().optional().describe('For a server that runs on your computer: the command that starts it, e.g. "npx".'),
    args: z.array(z.string()).optional().describe('Arguments for the command, e.g. ["-y", "@playwright/mcp@latest"].'),
    env: z.record(z.string(), z.string()).optional().describe('Environment variables for the command, e.g. { "GITHUB_TOKEN": "${{ secrets.user.GITHUB_TOKEN }}" }.'),
    cwd: z.string().optional().describe('Folder the command runs in.'),
    serverUrl: z.string().optional().describe('For a remote server: its URL, e.g. "https://mcp.example.com/mcp/". Remote servers must use the Streamable HTTP transport.'),
    headers: z.record(z.string(), z.string()).optional().describe('HTTP headers sent to a remote server, e.g. { "Authorization": "Bearer <token>" }.'),
  })
  .describe('One MCP server: a command (with args, env and cwd) for a local server, or a serverUrl (with headers) for a remote one.');

const settingsSchema = z
  .looseObject({
    permissions: z.looseObject({
      allow: z.array(z.string()).optional().describe('Tool calls the agent may make without asking.'),
      deny: z.array(z.string()).optional().describe('Tool calls the agent may never make.'),
    }).optional().describe('Which tool calls the agent runs without asking (allow) and which it never runs (deny).'),
  })
  .describe('Keys to set in ~/.gemini/antigravity-cli/settings.json, like permissions. Each key you declare is replaced as a whole; the others stay.');

const schema = z
  .object({
    settings: settingsSchema.optional(),
    mcpServers: z.record(z.string(), mcpServerSchema).optional()
      .describe('MCP servers to add to ~/.gemini/config/mcp_config.json, by name, e.g. { "playwright": { "command": "npx", "args": ["-y", "@playwright/mcp@latest"] } }. Servers you added yourself stay.'),
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/antigravity-cli/README.md' })
  .describe('Installs the Antigravity CLI (agy), Google\'s AI coding agent for the terminal that replaced the Gemini CLI, and manages its settings and MCP servers.');

export type AntigravityCliConfig = z.infer<typeof schema>;

const defaultConfig: Partial<AntigravityCliConfig> = {
  mcpServers: {},
};

const exampleMcp: ExampleConfig = {
  title: 'Antigravity CLI with a browser and GitHub',
  description: 'Install the Antigravity CLI and give it two MCP servers: Playwright to drive a browser and GitHub\'s remote server to read issues and pull requests.',
  configs: [{
    type: 'antigravity-cli',
    mcpServers: {
      playwright: { command: 'npx', args: ['-y', '@playwright/mcp@latest'] },
      github: {
        serverUrl: 'https://api.githubcopilot.com/mcp/',
        headers: { Authorization: 'Bearer <Replace me here!>' },
      },
    },
  }],
};

const exampleProject: ExampleConfig = {
  title: 'Antigravity CLI next to a cloned project',
  description: 'Install Node.js for MCP servers that run with npx, clone a project and set up the Antigravity CLI with the Playwright MCP server to work on it.',
  configs: [
    { type: 'nvm', nodeVersions: ['lts'], global: 'lts' },
    { type: 'git-repository', repository: 'https://github.com/vercel/next.js.git', directory: '~/projects/next.js' },
    {
      type: 'antigravity-cli',
      mcpServers: {
        playwright: { command: 'npx', args: ['-y', '@playwright/mcp@latest'] },
      },
    },
  ],
};

export class AntigravityCliResource extends Resource<AntigravityCliConfig> {
  getSettings(): ResourceSettings<AntigravityCliConfig> {
    return {
      id: 'antigravity-cli',
      operatingSystems: [OS.Darwin, OS.Linux],
      requires: { linux: ['curl'] },
      schema,
      parameterSettings: {
        settings: { stateful: new AntigravitySettingsParameter(), order: 1 },
        mcpServers: { stateful: new AntigravityMcpServersParameter(), order: 2, primary: true },
        'mcpServers.*.env.*': { isSensitive: true },
        'mcpServers.*.headers.*': { isSensitive: true },
      },
      destroy: {
        // Take the declared settings and servers out of their files, which the uninstall keeps
        removeStatefulParametersFirst: true,
      },
      registry: {
        category: ResourceCategory.AI_TOOLS,
        keywords: ['agy', 'gemini', 'gemini-cli', 'google', 'agent', 'coding-agent', 'mcp'],
        homepage: 'https://antigravity.google',
        alternatives: ['claude-code', 'codex', 'opencode'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleMcp,
          example2: exampleProject,
        },
      },
    };
  }

  async refresh(): Promise<Partial<AntigravityCliConfig> | null> {
    const { status } = await getPty().spawnSafe('command -v agy');
    if (status === SpawnStatus.SUCCESS) return {};

    // Installed, but the shell hasn't picked up ~/.local/bin yet
    return await fileExists(binaryPath()) ? {} : null;
  }

  async create(_plan: CreatePlan<AntigravityCliConfig>): Promise<void> {
    const binDir = path.dirname(binaryPath());
    await fs.mkdir(binDir, { recursive: true });

    // The script only takes --dir. Codify also adds ~/.local/bin to PATH itself, with the same line other resources use
    await runInstallScript(INSTALL_SCRIPT_URL, { shell: 'bash', args: ['--dir', binDir], interactive: true });

    await FileUtils.addPathToShellRc(binDir, false);
    process.env.PATH = `${binDir}:${process.env.PATH ?? ''}`;
    CodifyCliSender.sendApplyNote(ApplyNotes.NEW_SHELL_REQUIRED, 'antigravity-cli');
  }

  async destroy(_plan: DestroyPlan<AntigravityCliConfig>): Promise<void> {
    await fs.rm(binaryPath(), { force: true });

    // ~/.local/bin is shared with other installers (Claude Code, uv, pipx), so its PATH line stays
    Utils.log(`Kept ${path.join(os.homedir(), '.gemini')} (your Antigravity settings, sign in, skills and MCP servers). Delete ~/.gemini/antigravity-cli to remove the CLI's settings too.`);
  }
}
