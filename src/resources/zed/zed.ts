import {
  ApplyNotes,
  CodifyCliSender,
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  FileUtils,
  getPty,
  PackageManager,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { runInstallScript } from '../../utils/download.js';
import { keepingPaths } from '../../utils/keep-paths.js';
import { ZedExtensionsParameter, ZedMcpServersParameter, ZedSettingsParameter, zedDataDirectory } from './parameters.js';
import { EXTENSIONS_KEY, MCP_SERVERS_KEY, zedSettingsPath } from './zed-settings.js';

const INSTALL_SCRIPT_URL = 'https://zed.dev/install.sh';

const mcpServerSchema = z.object({
  command: z.string().optional().describe('The program that starts a local server, e.g. "npx".'),
  args: z.array(z.string()).optional().describe('Arguments for the command, e.g. ["-y", "@playwright/mcp"].'),
  env: z.record(z.string(), z.string()).optional().describe('Environment variables for the command, like an API key.'),
  url: z.string().optional().describe('Address of a remote server, instead of a command, e.g. "https://mcp.context7.com/mcp".'),
  headers: z.record(z.string(), z.string()).optional().describe('HTTP headers for a remote server. Without an Authorization header, Zed signs you in with the browser when the server asks for it.'),
}).describe('An MCP server: a command to run, or the URL of a remote one.');

export const schema = z.object({
  extensions: z.array(z.string().regex(/^[\da-z][\w-]*$/))
    .optional()
    .describe('Extensions Zed installs the next time it starts: languages, themes and icon themes, by their id on zed.dev/extensions, e.g. ["toml", "dockerfile", "catppuccin"].'),
  settings: z.record(z.string(), z.unknown())
    .refine((settings) => !(EXTENSIONS_KEY in settings) && !(MCP_SERVERS_KEY in settings), {
      message: `Use the extensions parameter instead of ${EXTENSIONS_KEY}, and mcpServers instead of ${MCP_SERVERS_KEY}`,
    })
    .optional()
    .describe('Keys to set in Zed\'s settings.json, e.g. { "vim_mode": true, "buffer_font_size": 14, "format_on_save": "on" }. Keys you don\'t list stay, and so do the comments in the file. Extensions and MCP servers have their own parameters.'),
  mcpServers: z.record(z.string(), mcpServerSchema)
    .optional()
    .describe('MCP servers that give Zed\'s AI agent more tools (context_servers in settings.json), e.g. { "playwright": { "command": "npx", "args": ["-y", "@playwright/mcp"] } }.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/zed/README.md' })
  .describe('Installs Zed, the fast open source code editor with a built-in AI agent and live collaboration, and manages its extensions, settings.json and MCP servers.');

export type ZedConfig = z.infer<typeof schema>;

const defaultConfig: Partial<ZedConfig> = {
  extensions: [],
  settings: {},
};

const exampleEveryday: ExampleConfig = {
  title: 'Zed with a theme, languages and format on save',
  description: 'Install Zed with the Catppuccin theme, support for TOML, Dockerfile and SQL files, and formatting every time you save.',
  configs: [{
    type: 'zed',
    extensions: ['catppuccin', 'toml', 'dockerfile', 'sql'],
    settings: {
      theme: 'Catppuccin Mocha',
      buffer_font_size: 14,
      format_on_save: 'on',
      autosave: 'on_focus_change',
    },
  }],
};

const exampleAgent: ExampleConfig = {
  title: 'Zed with an AI agent that can use a browser',
  description: 'Install Node.js and Zed, and give Zed\'s agent the Playwright MCP server so it can open and test your web pages.',
  configs: [
    { type: 'nvm', nodeVersions: ['lts'], global: 'lts' },
    {
      type: 'zed',
      settings: { vim_mode: false, telemetry: { diagnostics: false, metrics: false } },
      mcpServers: {
        playwright: { command: 'npx', args: ['-y', '@playwright/mcp'] },
      },
      dependsOn: ['nvm'],
    },
  ],
};

export class ZedResource extends Resource<ZedConfig> {
  getSettings(): ResourceSettings<ZedConfig> {
    return {
      id: 'zed',
      operatingSystems: [OS.Darwin, OS.Linux],
      requires: { macOS: ['homebrew'], linux: ['curl'] },
      schema,
      parameterSettings: {
        extensions: { stateful: new ZedExtensionsParameter(), order: 1, primary: true },
        settings: { stateful: new ZedSettingsParameter(), order: 2 },
        mcpServers: { stateful: new ZedMcpServersParameter(), order: 3 },
        'mcpServers.*.env.*': { isSensitive: true },
        'mcpServers.*.headers.*': { isSensitive: true },
      },
      destroy: {
        // Take the declared keys out of settings.json, which the uninstall keeps
        removeStatefulParametersFirst: true,
      },
      registry: {
        category: ResourceCategory.EDITORS_IDES,
        keywords: ['editor', 'ide', 'ai', 'agent', 'rust', 'vim', 'pair-programming', 'mcp', 'zed-industries'],
        homepage: 'https://zed.dev',
        alternatives: ['vscode', 'cursor', 'sublime-text'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleEveryday,
          example2: exampleAgent,
        },
      },
    };
  }

  override async refresh(): Promise<Partial<ZedConfig> | null> {
    return await findZed() ? {} : null;
  }

  override async create(_plan: CreatePlan<ZedConfig>): Promise<void> {
    if (Utils.isMacOS()) {
      await Utils.installViaPkgMgr('zed', { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW);
      return;
    }

    // Unpacks Zed into ~/.local/zed.app and links it as ~/.local/bin/zed, which Zed keeps up to date by itself
    await runInstallScript(INSTALL_SCRIPT_URL);
    await FileUtils.addPathToShellRc(localBin(), false);
    CodifyCliSender.sendApplyNote(ApplyNotes.NEW_SHELL_REQUIRED, 'zed');
  }

  override async destroy(_plan: DestroyPlan<ZedConfig>): Promise<void> {
    const installed = await findZed();
    if (!installed) return;

    if (Utils.isMacOS()) {
      const { status } = await getPty().spawnSafe('brew list --cask zed', { interactive: true });
      if (status === SpawnStatus.SUCCESS) {
        await keepingPaths(
          [path.dirname(zedSettingsPath()), zedDataDirectory()],
          () => Utils.uninstallViaPkgMgr('zed', { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW),
        );
      } else {
        await fs.rm(installed, { recursive: true, force: true });
      }
    } else if (installed === linuxApp()) {
      await this.uninstallLinux();
    } else {
      Utils.log(`Leaving ${installed}: Zed was installed there by something other than Codify. Remove it the way you installed it.`);
      return;
    }

    Utils.log(`Kept your Zed settings (${path.dirname(zedSettingsPath())}) and Zed's data, like conversations and extensions (${zedDataDirectory()}). Delete them to remove everything.`);
  }

  private async uninstallLinux(): Promise<void> {
    const link = path.join(localBin(), 'zed');
    const target = await fs.readlink(link).catch(() => '');
    if (target.startsWith(linuxApp())) {
      await fs.rm(link, { force: true });
    }

    await fs.rm(linuxApp(), { recursive: true, force: true });
    await fs.rm(path.join(os.homedir(), '.local', 'share', 'applications', 'dev.zed.Zed.desktop'), { force: true });

    // Other tools (uv, Claude Code) live in ~/.local/bin too, so it only leaves PATH once it's empty
    const others = await fs.readdir(localBin()).catch(() => [] as string[]);
    if (others.length === 0) {
      await FileUtils.removeLineFromShellRc(`export PATH="${localBin()}:$PATH"`);
    }
  }
}

function localBin(): string {
  return path.join(os.homedir(), '.local', 'bin');
}

function linuxApp(): string {
  return path.join(os.homedir(), '.local', 'zed.app');
}

/** Where Zed is installed, or undefined */
async function findZed(): Promise<string | undefined> {
  const apps = Utils.isMacOS()
    ? ['/Applications/Zed.app', path.join(os.homedir(), 'Applications', 'Zed.app')]
    : [linuxApp()];
  for (const app of apps) {
    if (await FileUtils.dirExists(app)) return app;
  }

  if (Utils.isMacOS()) return undefined;

  // Distributions package it as zeditor or zedit: zed is the event daemon of the ZFS file system there, so a `zed`
  // on PATH only counts when Homebrew installed it
  for (const command of ['zeditor', 'zedit', '/home/linuxbrew/.linuxbrew/bin/zed']) {
    const { status, data } = await getPty().spawnSafe(`command -v ${command}`, { interactive: true });
    if (status === SpawnStatus.SUCCESS) return data.trim().split('\n').at(-1)!.trim();
  }

  return undefined;
}
