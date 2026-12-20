import {
  CreatePlan,
  DestroyPlan,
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
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { CURSOR_WINGET_ID, cursorWindowsCliCandidates, cursorWindowsInstallDir, findCursorApps, pathExists } from './cursor-paths.js';
import { windowsFolders } from '../../utils/windows-paths.js';
import { ExtensionsParameter } from './extensions-parameter.js';
import { McpServersParameter } from './mcp-servers-parameter.js';
import { SettingsParameter } from './settings-parameter.js';
import { shellArg } from '../../utils/shell-escape.js';
import { downloadFile } from '../../utils/download.js';

export const CURSOR_LOCAL_BIN = path.join(os.homedir(), '.local', 'bin');
const CURSOR_LOCAL_BIN_EXPORT = `export PATH="${CURSOR_LOCAL_BIN}:$PATH"`;

export const mcpServerSchema = z.object({
  command: z.string().optional().describe('Command used to launch a stdio MCP server (e.g. "npx").'),
  args: z.array(z.string()).optional().describe('Arguments passed to the command.'),
  env: z.record(z.string(), z.string()).optional().describe('Environment variables passed to the server process. Values are treated as sensitive.'),
  url: z.string().optional().describe('URL of a remote (HTTP/SSE) MCP server. Use instead of command.'),
});
export type McpServer = z.infer<typeof mcpServerSchema>;
export type McpServers = Record<string, McpServer>;

const schema = z.object({
  directory: z
    .string()
    .describe('Directory to install Cursor into. Defaults to /Applications on macOS and ~/.local/bin on Linux (AppImage installs). Not used on Windows.')
    .optional(),
  extensions: z
    .array(z.string())
    .describe('Cursor extensions to install, e.g. ["ms-python.python", "eamodio.gitlens"].')
    .optional(),
  settings: z
    .record(z.string(), z.unknown())
    .describe('Settings to merge into Cursor\'s settings.json. Keys you don\'t list are kept.')
    .optional(),
  mcpServers: z
    .record(z.string(), mcpServerSchema)
    .describe('MCP servers to configure in ~/.cursor/mcp.json.')
    .optional(),
});

export type CursorConfig = z.infer<typeof schema>;

const defaultConfig: Partial<CursorConfig> = {
  extensions: [],
};

const exampleAi: ExampleConfig = {
  title: 'AI-powered development setup',
  description: 'Install Cursor with popular development extensions and editor settings for productive AI-assisted coding.',
  configs: [{
    type: 'cursor',
    extensions: ['ms-python.python', 'eamodio.gitlens', 'esbenp.prettier-vscode'],
    settings: {
      'editor.fontSize': 14,
      'editor.formatOnSave': true,
      'editor.tabSize': 2,
    },
  }],
};

const exampleWithMcp: ExampleConfig = {
  title: 'Cursor with MCP servers',
  description: 'Configure Cursor with MCP servers for extended AI capabilities including filesystem and GitHub access.',
  configs: [{
    type: 'cursor',
    extensions: ['ms-python.python', 'eamodio.gitlens'],
    mcpServers: {
      filesystem: {
        command: 'npx',
        args: ['-y', '@modelcontextprotocol/server-filesystem', '/home/user/projects'],
      },
      github: {
        command: 'npx',
        args: ['-y', '@modelcontextprotocol/server-github'],
        env: { GITHUB_PERSONAL_ACCESS_TOKEN: '<Replace me here!' },
      },
    },
  }],
};

export class CursorResource extends Resource<CursorConfig> {
  getSettings(): ResourceSettings<CursorConfig> {
    return {
      id: 'cursor',
      description: 'Installs Cursor, the AI code editor based on VS Code, and manages its extensions, settings.json and MCP servers.',
      requires: { macOS: ['homebrew'] },
      operatingSystems: [OS.Darwin, OS.Linux, OS.Windows],
      schema,
      parameterSettings: {
        directory: {
          type: 'directory',
          default: Utils.isMacOS()
            ? '/Applications'
            : (Utils.isWindows() ? cursorWindowsInstallDir(windowsFolders().localAppData) : CURSOR_LOCAL_BIN),
        },
        extensions: { stateful: new ExtensionsParameter(), order: 1 },
        settings: { stateful: new SettingsParameter(), order: 2 },
        mcpServers: { stateful: new McpServersParameter(), order: 3 },
        'mcpServers.*.env.*': { isSensitive: true },
      },
      registry: {
        category: ResourceCategory.EDITORS_IDES,
        keywords: ['editor', 'ai'],
        homepage: 'https://cursor.com',
        defaultConfig,
        exampleConfigs: {
          example1: exampleAi,
          example2: exampleWithMcp,
        },
      },
    };
  }

  override async refresh(parameters: Partial<CursorConfig>): Promise<Partial<CursorConfig> | null> {
    const isInstalled = await this.isCursorInstalled(parameters.directory);
    return isInstalled ? parameters : null;
  }

  override async create(plan: CreatePlan<CursorConfig>): Promise<void> {
    if (Utils.isMacOS()) {
      await this.installMacOS();
    } else if (Utils.isLinux()) {
      await this.installLinux(plan);
    } else if (Utils.isWindows()) {
      await Utils.installViaPkgMgr(CURSOR_WINGET_ID, undefined, PackageManager.WINGET);
    } else {
      throw new Error('Unsupported operating system');
    }
  }

  override async destroy(plan: DestroyPlan<CursorConfig>): Promise<void> {
    const $ = getPty();

    if (Utils.isMacOS()) {
      const directory = plan.currentConfig.directory ?? '/Applications';
      for (const appPath of await findCursorApps(directory)) {
        await $.spawn(`rm -rf ${shellArg(appPath)}`);
      }
    } else if (Utils.isLinux()) {
      const aptCheck = await $.spawnSafe('which apt-get');
      const dnfCheck = await $.spawnSafe('which dnf');
      const yumCheck = await $.spawnSafe('which yum');
      if (aptCheck.status === SpawnStatus.SUCCESS || dnfCheck.status === SpawnStatus.SUCCESS || yumCheck.status === SpawnStatus.SUCCESS) {
        await Utils.uninstallViaPkgMgr('cursor');
      } else {
        const directory = plan.currentConfig.directory ?? CURSOR_LOCAL_BIN;
        await $.spawnSafe(`rm -f ${shellArg(path.join(directory, 'cursor'))}`);
        await FileUtils.removeLineFromShellRc(CURSOR_LOCAL_BIN_EXPORT);
      }
    } else if (Utils.isWindows()) {
      await Utils.uninstallViaPkgMgr(CURSOR_WINGET_ID, undefined, PackageManager.WINGET);
    }
  }

  private async isCursorInstalled(directory?: string | null): Promise<boolean> {
    if (Utils.isMacOS()) {
      const apps = await findCursorApps(directory ?? '/Applications');
      return apps.length > 0;
    }

    if (Utils.isLinux()) {
      const $ = getPty();
      const result = await $.spawnSafe('which cursor');
      return result.status === SpawnStatus.SUCCESS;
    }

    if (Utils.isWindows()) {
      for (const candidate of cursorWindowsCliCandidates(windowsFolders().localAppData)) {
        if (await pathExists(candidate)) return true;
      }

      // Installed somewhere else: its cursor.cmd is on the Path
      const $ = getPty();
      const result = await $.spawnSafe('Get-Command cursor.cmd -ErrorAction Stop | Out-Null');
      return result.status === SpawnStatus.SUCCESS;
    }

    return false;
  }

  private async installMacOS(): Promise<void> {
    const $ = getPty();
    await Utils.installViaPkgMgr('cursor', { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW);
  }

  private async installLinux(plan: CreatePlan<CursorConfig>): Promise<void> {
    const $ = getPty();

    const aptCheck = await $.spawnSafe('which apt-get');
    if (aptCheck.status === SpawnStatus.SUCCESS) {
      // apt reads an armored key when the file ends in .asc, so gpg isn't needed
      await downloadFile('https://downloads.cursor.com/keys/anysphere.asc', '/etc/apt/keyrings/cursor.asc', { requiresRoot: true });
      await $.spawn(
        'bash -c \'echo "deb [arch=amd64,arm64 signed-by=/etc/apt/keyrings/cursor.asc] https://downloads.cursor.com/aptrepo stable main" | tee /etc/apt/sources.list.d/cursor.list > /dev/null\'',
        { requiresRoot: true },
      );
      await Utils.installViaPkgMgr('cursor');
      return;
    }

    const dnfCheck = await $.spawnSafe('which dnf');
    const yumCheck = await $.spawnSafe('which yum');
    if (dnfCheck.status === SpawnStatus.SUCCESS || yumCheck.status === SpawnStatus.SUCCESS) {
      const pkgMgr = dnfCheck.status === SpawnStatus.SUCCESS ? 'dnf' : 'yum';
      await $.spawn(
        `${pkgMgr} config-manager --add-repo https://downloads.cursor.com/yumrepo/cursor.repo`,
        { requiresRoot: true },
      );
      await Utils.installViaPkgMgr('cursor');
      return;
    }

    // Fallback (Arch and others): AppImage. AppImages run through FUSE 2, which Arch doesn't install by default.
    if (Utils.isArchBased() && (await $.spawnSafe('pacman -Q fuse2')).status !== SpawnStatus.SUCCESS) {
      Utils.log('Installing fuse2, which Cursor\'s AppImage needs to run.');
      await Utils.installViaPkgMgr('fuse2', undefined, PackageManager.PACMAN);
    }

    const isArm = await Utils.isArmArch();
    const downloadUrl = `https://api2.cursor.sh/updates/download/golden/linux-${isArm ? 'arm64' : 'x64'}/cursor/latest`;
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cursor-'));
    const tmpAppImage = path.join(tmpDir, 'cursor.AppImage');

    try {
      await FileUtils.downloadFile(downloadUrl, tmpAppImage);
      const destDir = plan.desiredConfig.directory ?? CURSOR_LOCAL_BIN;
      await fs.mkdir(destDir, { recursive: true });
      const destPath = path.join(destDir, 'cursor');
      await fs.rename(tmpAppImage, destPath);
      await $.spawn(`chmod +x ${shellArg(destPath)}`);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }

    await FileUtils.addToShellRc(CURSOR_LOCAL_BIN_EXPORT);
  }
}
