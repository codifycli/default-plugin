import { psQuote } from '@codifycli/plugin-core';

/**
 * The settings of windows-settings, each one stored in values of the current user's registry (HKCU). This table is the
 * only place that knows the registry: the resource reads and writes through it, and the tests check it.
 */

export type RegistryType = 'DWord' | 'String';

/** One registry value a setting writes */
export interface RegistryValue {
  /** The key, as a PowerShell path under HKCU: */
  key: string;
  name: string;
  type: RegistryType;
}

/** When Windows shows a change */
export type Takes = 'explorer' | 'immediately' | 'signOut';

export interface SettingDefinition<V = unknown> {
  /** The values it writes; the first one is read back */
  values: RegistryValue[];
  /** The data of each value for a setting value */
  toRegistry(value: V): Array<number | string>;
  /** The setting value of the first value's data (undefined: Windows' default applies, the value isn't set) */
  fromRegistry(data: number | string | undefined): V | undefined;
  takes: Takes;
}

const PERSONALIZE = String.raw`HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize`;
const ADVANCED = String.raw`HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced`;
const SEARCH = String.raw`HKCU:\Software\Microsoft\Windows\CurrentVersion\Search`;
const MOUSE = String.raw`HKCU:\Control Panel\Mouse`;
const KEYBOARD = String.raw`HKCU:\Control Panel\Keyboard`;

function asNumber(data: number | string | undefined): number | undefined {
  if (data === undefined || data === '') return undefined;
  const value = Number(data);
  return Number.isNaN(value) ? undefined : value;
}

/** A DWORD that is 1 for one value of a two value setting and 0 for the other */
function flag<V>(key: string, name: string, one: V, zero: V, takes: Takes, windowsDefault: V, oneData = 1, zeroData = 0): SettingDefinition<V> {
  return {
    fromRegistry(data) {
      const value = asNumber(data);
      if (value === undefined) return windowsDefault;
      if (value === oneData) return one;
      if (value === zeroData) return zero;
      return undefined;
    },
    takes,
    toRegistry: (value) => [value === one ? oneData : zeroData],
    values: [{ key, name, type: 'DWord' }],
  };
}

/** An enum stored as a DWORD, one number per option */
function choice<V extends string>(key: string, name: string, options: Record<V, number>, takes: Takes, windowsDefault: V): SettingDefinition<V> {
  return {
    fromRegistry(data) {
      const value = asNumber(data);
      if (value === undefined) return windowsDefault;
      return (Object.keys(options) as V[]).find((option) => options[option] === value);
    },
    takes,
    toRegistry: (value) => [options[value]],
    values: [{ key, name, type: 'DWord' }],
  };
}

/** A number stored as text (the Control Panel keys store numbers as REG_SZ) */
function textNumber(key: string, name: string, takes: Takes, windowsDefault: number): SettingDefinition<number> {
  return {
    fromRegistry: (data) => asNumber(data) ?? windowsDefault,
    takes,
    toRegistry: (value) => [String(value)],
    values: [{ key, name, type: 'String' }],
  };
}

export const THEMES = ['light', 'dark'] as const;
export const TASKBAR_ALIGNMENTS = ['left', 'center'] as const;
export const SEARCH_BOX_MODES = ['hidden', 'icon', 'box', 'iconAndLabel'] as const;

export const SETTINGS = {
  /** Settings > Personalization > Colors > Choose your default app mode */
  appsTheme: flag<typeof THEMES[number]>(PERSONALIZE, 'AppsUseLightTheme', 'light', 'dark', 'immediately', 'light'),
  /** Settings > Personalization > Colors > Choose your default Windows mode (taskbar, Start) */
  systemTheme: flag<typeof THEMES[number]>(PERSONALIZE, 'SystemUsesLightTheme', 'light', 'dark', 'immediately', 'light'),
  /** File Explorer > View > File name extensions. The value hides them, so it is inverted */
  showFileExtensions: flag<boolean>(ADVANCED, 'HideFileExt', false, true, 'explorer', false),
  /** File Explorer > View > Hidden items: 1 shows them, 2 hides them */
  showHiddenFiles: flag<boolean>(ADVANCED, 'Hidden', true, false, 'explorer', false, 1, 2),
  /** Settings > Personalization > Taskbar > Taskbar behaviors > Taskbar alignment (Windows 11) */
  taskbarAlignment: choice<typeof TASKBAR_ALIGNMENTS[number]>(ADVANCED, 'TaskbarAl', { center: 1, left: 0 }, 'explorer', 'center'),
  /** Settings > Personalization > Taskbar > Search */
  searchBoxMode: choice<typeof SEARCH_BOX_MODES[number]>(SEARCH, 'SearchboxTaskbarMode', { box: 2, hidden: 0, icon: 1, iconAndLabel: 3 }, 'explorer', 'box'),
  /** Settings > Personalization > Start > Show recommended files in Start, recent files in File Explorer and Jump Lists */
  startShowRecentFiles: flag<boolean>(ADVANCED, 'Start_TrackDocs', true, false, 'explorer', true),
  /** Settings > Personalization > Start > Show recommendations for tips, shortcuts, new apps, and more (Windows 11) */
  startShowRecommendations: flag<boolean>(ADVANCED, 'Start_IrisRecommendations', true, false, 'explorer', true),
  /**
   * Control Panel > Mouse > Pointer Options > Enhance pointer precision. Windows turns it on and off with three values
   * together: MouseSpeed 1 with thresholds 6 and 10, or all three 0.
   */
  mouseAcceleration: {
    fromRegistry(data) {
      const value = asNumber(data);
      if (value === undefined) return true;
      return value !== 0;
    },
    takes: 'signOut',
    toRegistry: (value) => (value ? ['1', '6', '10'] : ['0', '0', '0']),
    values: [
      { key: MOUSE, name: 'MouseSpeed', type: 'String' },
      { key: MOUSE, name: 'MouseThreshold1', type: 'String' },
      { key: MOUSE, name: 'MouseThreshold2', type: 'String' },
    ],
  } satisfies SettingDefinition<boolean>,
  /** Control Panel > Keyboard > Repeat delay: 0 (shortest, about 250 ms) to 3 (longest, about 1 s) */
  keyRepeatDelay: textNumber(KEYBOARD, 'KeyboardDelay', 'signOut', 1),
  /** Control Panel > Keyboard > Repeat rate: 0 (slowest, about 2.5 per second) to 31 (fastest, about 30 per second) */
  keyRepeatRate: textNumber(KEYBOARD, 'KeyboardSpeed', 'signOut', 31),
} satisfies Record<string, SettingDefinition<any>>;

export type SettingName = keyof typeof SETTINGS;
export const SETTING_NAMES = Object.keys(SETTINGS) as SettingName[];

function valueId(value: RegistryValue): string {
  return `${value.key}\\${value.name}`;
}

/**
 * A script that prints the data of the first value of each setting as JSON, keyed by the setting's name: `null` when
 * the value isn't set. Read with {@link parseReadOutput}.
 */
export function buildReadScript(names: SettingName[]): string {
  const lines = ['$codifyOut = [ordered]@{}'];
  for (const name of names) {
    const [first] = SETTINGS[name].values;
    lines.push(`$codifyOut[${psQuote(name)}] = (Get-ItemProperty -LiteralPath ${psQuote(first.key)} -Name ${psQuote(first.name)} -ErrorAction SilentlyContinue).${psQuote(first.name)}`);
  }

  lines.push('$codifyOut | ConvertTo-Json -Compress');
  return lines.join('\n');
}

/** Turns the output of {@link buildReadScript} into setting values. Values Windows doesn't know are left out */
export function parseReadOutput(output: string, names: SettingName[]): Partial<Record<SettingName, unknown>> {
  const start = output.indexOf('{');
  const json = start === -1 ? {} : JSON.parse(output.slice(start)) as Record<string, null | number | string>;
  const result: Partial<Record<SettingName, unknown>> = {};
  for (const name of names) {
    const data = json[name];
    const value = (SETTINGS[name] as SettingDefinition).fromRegistry(data === null || data === undefined ? undefined : data);
    if (value !== undefined) {
      result[name] = value;
    }
  }

  return result;
}

/** The PowerShell that writes a setting: creates the key if it's missing, then sets every value */
export function buildWriteScript(name: SettingName, value: unknown): string {
  const setting = SETTINGS[name] as SettingDefinition;
  const data = setting.toRegistry(value);
  const keys = [...new Set(setting.values.map((registryValue) => registryValue.key))];

  return [
    ...keys.map((key) => `if (-not (Test-Path -LiteralPath ${psQuote(key)})) { New-Item -Path ${psQuote(key)} -Force | Out-Null }`),
    ...setting.values.map((registryValue, i) => {
      const item = registryValue.type === 'DWord' ? String(data[i]) : psQuote(String(data[i]));
      return `New-ItemProperty -LiteralPath ${psQuote(registryValue.key)} -Name ${psQuote(registryValue.name)} -PropertyType ${registryValue.type} -Value ${item} -Force | Out-Null`;
    }),
  ].join('\n');
}

/** Every registry value the settings use, for the README and the tests */
export function registryValues(): string[] {
  return SETTING_NAMES.flatMap((name) => SETTINGS[name].values.map(valueId));
}

export const EXPLORER_NOTE = 'Restart Explorer (sign out and back in, or end "Windows Explorer" in Task Manager and run explorer.exe) to see the changes to File Explorer, the taskbar and Start.';
export const SIGN_OUT_NOTE = 'Sign out and back in for the new mouse and keyboard settings to apply.';
