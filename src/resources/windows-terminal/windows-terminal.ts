import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  PackageManager,
  ParameterChange,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory, ResourceOs } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
  TerminalSettings,
  WINDOWS_TERMINAL_WINGET_ID,
  findSettingsFile,
  readTerminalSettings,
  removeTerminalSettings,
  writeTerminalSettings,
  withoutEmptyProfileDefaults,
} from './terminal-utils.js';

export const schema = z.object({
  installApp: z.boolean().optional()
    .describe('Install Windows Terminal with winget when it is missing. Defaults to true. Windows 11 comes with it.'),
  defaultProfile: z.string().min(1).optional()
    .describe('The profile a new tab opens, by its name in the tab menu, e.g. "PowerShell", "Ubuntu" or "Command Prompt".'),
  theme: z.string().min(1).optional()
    .describe('The theme of the window and tabs: dark, light, system (follows Windows), or the name of a theme in settings.json.'),
  copyOnSelect: z.boolean().optional()
    .describe('Copy text to the clipboard as soon as it is selected, without pressing Ctrl+C.'),
  profileDefaults: z.object({
    fontFace: z.string().min(1).optional()
      .describe('The font of every profile, e.g. "Cascadia Code" or "JetBrainsMono Nerd Font".'),
    fontSize: z.number().min(1).max(128).optional()
      .describe('The font size in points, e.g. 12.'),
    colorScheme: z.string().min(1).optional()
      .describe('The color scheme of every profile, e.g. "One Half Dark", "Campbell" or a scheme in settings.json.'),
    opacity: z.number().int().min(0).max(100).optional()
      .describe('Background opacity in percent, from 0 (see through) to 100 (opaque).'),
    cursorShape: z.enum(['bar', 'vintage', 'underscore', 'filledBox', 'emptyBox', 'doubleUnderscore']).optional()
      .describe('The shape of the cursor.'),
  }).optional()
    .describe('Settings every profile gets unless it sets its own (profiles.defaults in settings.json).'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/windows-terminal/README.md' })
  .describe('Installs Windows Terminal, Microsoft\'s tabbed terminal for PowerShell, Command Prompt and WSL, and sets its default profile, theme, font, color scheme and copy on select in settings.json.');

export type WindowsTerminalConfig = z.infer<typeof schema>;

const defaultConfig: Partial<WindowsTerminalConfig> = {
  installApp: true,
  theme: 'system',
  profileDefaults: {
    fontFace: 'Cascadia Mono',
    fontSize: 12,
  },
};

const exampleSetup: ExampleConfig = {
  title: 'Windows Terminal with PowerShell 7',
  description: 'Install Windows Terminal and PowerShell 7, open PowerShell 7 in new tabs, and use Cascadia Code with the One Half Dark colors.',
  configs: [
    {
      type: 'winget',
      os: [ResourceOs.WINDOWS],
      packages: ['Microsoft.PowerShell'],
    },
    {
      type: 'windows-terminal',
      os: [ResourceOs.WINDOWS],
      defaultProfile: 'PowerShell',
      theme: 'dark',
      copyOnSelect: true,
      profileDefaults: {
        fontFace: 'Cascadia Code',
        fontSize: 12,
        colorScheme: 'One Half Dark',
      },
    },
  ],
};

const exampleWsl: ExampleConfig = {
  title: 'Open Ubuntu in Windows Terminal',
  description: 'Install Ubuntu on WSL and make it the profile Windows Terminal opens, with a slightly see through background.',
  configs: [
    {
      type: 'wsl',
      os: [ResourceOs.WINDOWS],
      distribution: 'Ubuntu',
      username: 'dev',
      password: '${{ secrets.user.WSL_PASSWORD }}',
    },
    {
      type: 'windows-terminal',
      os: [ResourceOs.WINDOWS],
      dependsOn: ['wsl'],
      defaultProfile: 'Ubuntu',
      profileDefaults: {
        opacity: 90,
        cursorShape: 'bar',
      },
    },
  ],
};

type SettingKey = 'copyOnSelect' | 'defaultProfile' | 'profileDefaults' | 'theme';
const SETTING_KEYS: SettingKey[] = ['defaultProfile', 'theme', 'copyOnSelect', 'profileDefaults'];

async function exists(file: string): Promise<boolean> {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

function localAppData(): string {
  return process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData', 'Local');
}

async function settingsFile(): Promise<string> {
  return findSettingsFile(localAppData(), exists);
}

async function readText(file: string): Promise<null | string> {
  try {
    return await fs.readFile(file, 'utf8');
  } catch {
    return null;
  }
}

function settingsOf(config: Partial<WindowsTerminalConfig>, keys: SettingKey[] = SETTING_KEYS): TerminalSettings {
  return Object.fromEntries(keys.filter((key) => config[key] !== undefined).map((key) => [key, config[key]])) as TerminalSettings;
}

async function isInstalled(): Promise<boolean> {
  // wt.exe is an app execution alias in %LOCALAPPDATA%\Microsoft\WindowsApps, on the Path of every user
  const { status } = await getPty().spawnSafe('Get-Command wt.exe -ErrorAction Stop | Out-Null', { interactive: true });
  return status === SpawnStatus.SUCCESS;
}

export class WindowsTerminalResource extends Resource<WindowsTerminalConfig> {
  getSettings(): ResourceSettings<WindowsTerminalConfig> {
    return {
      id: 'windows-terminal',
      operatingSystems: [OS.Windows],
      schema,
      requires: { windows: ['winget'] },
      parameterSettings: {
        installApp: { type: 'boolean', default: true, setting: true },
        defaultProfile: { canModify: true, primary: true },
        theme: { canModify: true, primary: true },
        copyOnSelect: { type: 'boolean', canModify: true },
        profileDefaults: { type: 'object', canModify: true, primary: true },
      },
      registry: {
        category: ResourceCategory.SHELL_FILES,
        keywords: ['wt', 'windows', 'terminal-emulator', 'powershell', 'tabs', 'font', 'color-scheme'],
        homepage: 'https://learn.microsoft.com/windows/terminal/',
        alternatives: ['iterm2'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleSetup,
          example2: exampleWsl,
        },
      },
    };
  }

  override async refresh(parameters: Partial<WindowsTerminalConfig>): Promise<Partial<WindowsTerminalConfig> | null> {
    if (parameters.installApp !== false && !(await isInstalled())) {
      return null;
    }

    const text = await readText(await settingsFile());
    const current = text === null || text.trim() === '' ? { profileDefaults: {} } : readTerminalSettings(text);
    return { ...withoutEmptyProfileDefaults(current, parameters.profileDefaults), installApp: parameters.installApp };
  }

  override async create(plan: CreatePlan<WindowsTerminalConfig>): Promise<void> {
    if (plan.desiredConfig.installApp !== false && !(await isInstalled())) {
      await Utils.installViaPkgMgr(WINDOWS_TERMINAL_WINGET_ID, undefined, PackageManager.WINGET);
    }

    await this.write(settingsOf(plan.desiredConfig));
  }

  override async modify(pc: ParameterChange<WindowsTerminalConfig>, plan: ModifyPlan<WindowsTerminalConfig>): Promise<void> {
    if (!SETTING_KEYS.includes(pc.name as SettingKey)) {
      return;
    }

    await this.write(settingsOf(plan.desiredConfig, [pc.name as SettingKey]));
  }

  /** Removes the settings Codify set. Windows Terminal stays installed: Windows 11 comes with it */
  override async destroy(plan: DestroyPlan<WindowsTerminalConfig>): Promise<void> {
    const file = await settingsFile();
    const text = await readText(file);
    if (text === null) {
      return;
    }

    const updated = removeTerminalSettings(text, settingsOf(plan.currentConfig));
    if (updated !== text) {
      await fs.writeFile(file, updated, 'utf8');
      Utils.log(`Removed Codify's settings from ${file}. Windows Terminal stays installed.`);
    }
  }

  private async write(settings: TerminalSettings): Promise<void> {
    if (Object.keys(settings).length === 0) {
      return;
    }

    const file = await settingsFile();
    const text = (await readText(file)) ?? '';
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, writeTerminalSettings(text, settings), 'utf8');
    Utils.log(`Updated ${file}.`);
  }
}
