import {

  CreatePlan,
  ExampleConfig,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  getPty,
  runPowerShell,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory, ResourceOs } from '@codifycli/schemas';

import { sendApplyNoteOnce } from '../../utils/apply-note-once.js';

import {
  EXPLORER_NOTE,
  SEARCH_BOX_MODES,
  SETTINGS,
  SETTING_NAMES,
  SIGN_OUT_NOTE,
  SettingName,
  TASKBAR_ALIGNMENTS,
  THEMES,
  buildReadScript,
  buildWriteScript,
  parseReadOutput,
} from './settings-table.js';

export const schema = z.object({
  appsTheme: z.enum(THEMES).optional()
    .describe('Light or dark mode for apps (Settings > Personalization > Colors > Choose your default app mode).'),
  systemTheme: z.enum(THEMES).optional()
    .describe('Light or dark mode for Windows itself: the taskbar, Start and notifications.'),
  showFileExtensions: z.boolean().optional()
    .describe('Show file name extensions (.txt, .exe) in File Explorer. Windows hides them by default.'),
  showHiddenFiles: z.boolean().optional()
    .describe('Show hidden files and folders in File Explorer, like AppData.'),
  taskbarAlignment: z.enum(TASKBAR_ALIGNMENTS).optional()
    .describe('Where the taskbar icons sit on Windows 11: center (the default) or left, like Windows 10.'),
  searchBoxMode: z.enum(SEARCH_BOX_MODES).optional()
    .describe('How search shows on the taskbar: hidden, icon, box (the default) or iconAndLabel (Windows 11).'),
  startShowRecentFiles: z.boolean().optional()
    .describe('Show recently opened files in Start, File Explorer and Jump Lists.'),
  startShowRecommendations: z.boolean().optional()
    .describe('Show recommendations for tips, shortcuts and new apps in Start (Windows 11).'),
  mouseAcceleration: z.boolean().optional()
    .describe('Enhance pointer precision (mouse acceleration): the pointer moves farther when the mouse moves faster. Turn it off for a 1:1 feel.'),
  keyRepeatDelay: z.number().int().min(0).max(3).optional()
    .describe('How long a held key waits before it repeats: 0 (shortest, about 250 ms) to 3 (longest, about 1 second). Windows uses 1.'),
  keyRepeatRate: z.number().int().min(0).max(31).optional()
    .describe('How fast a held key repeats: 0 (slowest) to 31 (fastest, the Windows default).'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/windows-settings/README.md' })
  .describe('Sets common Windows preferences for your user: dark mode, file extensions and hidden files in File Explorer, taskbar alignment and search box, Start recommendations, mouse acceleration and key repeat.');

export type WindowsSettingsConfig = z.infer<typeof schema>;

const defaultConfig: Partial<WindowsSettingsConfig> = {
  appsTheme: 'dark',
  systemTheme: 'dark',
  showFileExtensions: true,
};

const exampleDeveloper: ExampleConfig = {
  title: 'Developer friendly Windows',
  description: 'Dark mode everywhere, file extensions and hidden files shown in File Explorer, and a taskbar aligned to the left with only a search icon.',
  configs: [{
    type: 'windows-settings',
    os: [ResourceOs.WINDOWS],
    appsTheme: 'dark',
    systemTheme: 'dark',
    showFileExtensions: true,
    showHiddenFiles: true,
    taskbarAlignment: 'left',
    searchBoxMode: 'icon',
  }],
};

const exampleQuietStart: ExampleConfig = {
  title: 'Quiet Start menu and fast keys',
  description: 'Turn off recent files and recommendations in Start, turn off mouse acceleration and make held keys repeat sooner and faster.',
  configs: [{
    type: 'windows-settings',
    os: [ResourceOs.WINDOWS],
    startShowRecentFiles: false,
    startShowRecommendations: false,
    mouseAcceleration: false,
    keyRepeatDelay: 0,
    keyRepeatRate: 31,
  }],
};

export class WindowsSettingsResource extends Resource<WindowsSettingsConfig> {
  getSettings(): ResourceSettings<WindowsSettingsConfig> {
    return {
      id: 'windows-settings',
      operatingSystems: [OS.Windows],
      schema,
      parameterSettings: {
        appsTheme: { canModify: true, primary: true },
        systemTheme: { canModify: true, primary: true },
        showFileExtensions: { type: 'boolean', canModify: true, primary: true },
        showHiddenFiles: { type: 'boolean', canModify: true, primary: true },
        taskbarAlignment: { canModify: true, primary: true },
        searchBoxMode: { canModify: true },
        startShowRecentFiles: { type: 'boolean', canModify: true },
        startShowRecommendations: { type: 'boolean', canModify: true },
        mouseAcceleration: { type: 'boolean', canModify: true },
        keyRepeatDelay: { type: 'number', canModify: true },
        keyRepeatRate: { type: 'number', canModify: true },
      },
      // Settings stay as they are: there is nothing to uninstall, and "the setting before Codify" isn't known
      destroy: {
        mode: 'never',
      },
      registry: {
        category: ResourceCategory.SYSTEM_DESKTOP,
        keywords: ['registry', 'dark-mode', 'light-mode', 'theme', 'taskbar', 'explorer', 'preferences', 'start-menu'],
        homepage: 'https://support.microsoft.com/windows',
        alternatives: ['macos-settings'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleDeveloper,
          example2: exampleQuietStart,
        },
      },
    };
  }

  /** Reads the declared settings. Windows always exists, so this never returns null */
  override async refresh(parameters: Partial<WindowsSettingsConfig>): Promise<Partial<WindowsSettingsConfig> | null> {
    const names = SETTING_NAMES.filter((name) => parameters[name] !== undefined);
    if (names.length === 0) {
      return {};
    }

    const { exitCode, stderr, stdout } = await runPowerShell(buildReadScript(names));
    if (exitCode !== 0) {
      throw new Error(`Unable to read the Windows settings from the registry:\n${stderr}`);
    }

    return parseReadOutput(stdout, names) as Partial<WindowsSettingsConfig>;
  }

  override async create(plan: CreatePlan<WindowsSettingsConfig>): Promise<void> {
    const names = SETTING_NAMES.filter((name) => plan.desiredConfig[name] !== undefined);
    for (const name of names) {
      await this.write(name, plan.desiredConfig[name]);
    }
  }

  override async modify(pc: ParameterChange<WindowsSettingsConfig>, plan: ModifyPlan<WindowsSettingsConfig>): Promise<void> {
    const name = pc.name as SettingName;
    if (plan.desiredConfig[name] !== undefined) {
      await this.write(name, plan.desiredConfig[name]);
    }
  }

  override async destroy(): Promise<void> {
    // destroy mode never: the settings are kept
  }

  private async write(name: SettingName, value: unknown): Promise<void> {
    await getPty().spawn(buildWriteScript(name, value));

    const { takes } = SETTINGS[name];
    if (takes === 'explorer') {
      sendApplyNoteOnce(EXPLORER_NOTE, 'windows-settings');
    } else if (takes === 'signOut') {
      sendApplyNoteOnce(SIGN_OUT_NOTE, 'windows-settings');
    }
  }
}
