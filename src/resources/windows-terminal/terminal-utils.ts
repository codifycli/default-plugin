import path from 'node:path';

import { JsonValue, parseJsonc, removeJsoncValue, setJsoncValue } from '../../utils/jsonc.js';

/**
 * Pure helpers of the windows-terminal resource: where settings.json is and how the config maps onto it. Nothing here
 * touches the file system (callers pass `exists`), so everything is unit tested on any OS.
 */

export const WINDOWS_TERMINAL_WINGET_ID = 'Microsoft.WindowsTerminal';

export interface ProfileDefaults {
  fontFace?: string;
  fontSize?: number;
  colorScheme?: string;
  opacity?: number;
  cursorShape?: 'bar' | 'doubleUnderscore' | 'emptyBox' | 'filledBox' | 'underscore' | 'vintage';
}

export interface TerminalSettings {
  defaultProfile?: string;
  theme?: string;
  copyOnSelect?: boolean;
  profileDefaults?: ProfileDefaults;
}

/** Where each key of profileDefaults lives in settings.json */
export const PROFILE_DEFAULT_PATHS: Record<keyof ProfileDefaults, string[]> = {
  colorScheme: ['profiles', 'defaults', 'colorScheme'],
  cursorShape: ['profiles', 'defaults', 'cursorShape'],
  fontFace: ['profiles', 'defaults', 'font', 'face'],
  fontSize: ['profiles', 'defaults', 'font', 'size'],
  opacity: ['profiles', 'defaults', 'opacity'],
};

/**
 * Where Windows Terminal keeps settings.json, in the order Codify looks: the Microsoft Store (and winget) build, the
 * Preview build, then unpackaged installs (Scoop, Chocolatey, the zip).
 */
export function settingsCandidates(localAppData: string): string[] {
  return [
    path.join(localAppData, 'Packages', 'Microsoft.WindowsTerminal_8wekyb3d8bbwe', 'LocalState', 'settings.json'),
    path.join(localAppData, 'Packages', 'Microsoft.WindowsTerminalPreview_8wekyb3d8bbwe', 'LocalState', 'settings.json'),
    path.join(localAppData, 'Microsoft', 'Windows Terminal', 'settings.json'),
  ];
}

/**
 * The settings.json in use: the first that exists, else the one of the Store build (Windows Terminal reads a file put
 * there before its first start).
 */
export async function findSettingsFile(localAppData: string, exists: (file: string) => Promise<boolean>): Promise<string> {
  const candidates = settingsCandidates(localAppData);
  for (const candidate of candidates) {
    if (await exists(candidate)) {
      return candidate;
    }
  }

  return candidates[0];
}

interface Profile {
  guid?: string;
  name?: string;
}

function profilesOf(settings: Record<string, JsonValue>): Profile[] {
  const profiles = settings.profiles;
  const list = Array.isArray(profiles)
    ? profiles
    : (profiles && typeof profiles === 'object' && Array.isArray(profiles.list) ? profiles.list : []);
  return list.filter((profile): profile is Record<string, JsonValue> => Boolean(profile) && typeof profile === 'object' && !Array.isArray(profile))
    .map((profile) => ({
      guid: typeof profile.guid === 'string' ? profile.guid : undefined,
      name: typeof profile.name === 'string' ? profile.name : undefined,
    }));
}

function asObject(value: JsonValue | undefined): Record<string, JsonValue> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

/** The name of the default profile: settings.json stores its GUID (or, written by hand, its name) */
export function defaultProfileName(settings: Record<string, JsonValue>): string | undefined {
  const value = settings.defaultProfile;
  if (typeof value !== 'string') {
    return undefined;
  }

  return profilesOf(settings).find((profile) => profile.guid?.toLowerCase() === value.toLowerCase())?.name ?? value;
}

/** What settings.json holds for each parameter. Keys it doesn't set are left out */
export function readTerminalSettings(text: string): TerminalSettings {
  const settings = asObject(parseJsonc(text));
  const result: TerminalSettings = {};

  const defaultProfile = defaultProfileName(settings);
  if (defaultProfile !== undefined) result.defaultProfile = defaultProfile;
  if (typeof settings.theme === 'string') result.theme = settings.theme;
  if (typeof settings.copyOnSelect === 'boolean') result.copyOnSelect = settings.copyOnSelect;

  const defaults = asObject(asObject(settings.profiles).defaults);
  const font = asObject(defaults.font);
  const profileDefaults: ProfileDefaults = {};
  // fontFace and fontSize directly on the profile are the format from before Windows Terminal 1.10
  const face = font.face ?? defaults.fontFace;
  const size = font.size ?? defaults.fontSize;
  if (typeof face === 'string') profileDefaults.fontFace = face;
  if (typeof size === 'number') profileDefaults.fontSize = size;
  if (typeof defaults.colorScheme === 'string') profileDefaults.colorScheme = defaults.colorScheme;
  if (typeof defaults.opacity === 'number') profileDefaults.opacity = defaults.opacity;
  if (typeof defaults.cursorShape === 'string') profileDefaults.cursorShape = defaults.cursorShape as ProfileDefaults['cursorShape'];
  result.profileDefaults = profileDefaults;

  return result;
}

/**
 * Leaves out profileDefaults when settings.json has none of them, unless the config asks for an empty object. Reporting
 * `{}` made destroy plan the removal of profileDefaults again after it had removed them
 */
export function withoutEmptyProfileDefaults(current: TerminalSettings, desired?: ProfileDefaults | null): TerminalSettings {
  const empty = Object.keys(current.profileDefaults ?? {}).length === 0;
  const wantsEmpty = desired !== undefined && desired !== null && Object.keys(desired).length === 0;
  if (!empty || wantsEmpty) {
    return current;
  }

  const { profileDefaults: _, ...rest } = current;
  return rest;
}

/** Writes the given parameters into settings.json. The default profile is written as its GUID when the profile is listed */
export function writeTerminalSettings(text: string, config: TerminalSettings): string {
  let result = text;

  if (config.defaultProfile !== undefined) {
    const settings = asObject(parseJsonc(result.trim() === '' ? '{}' : result));
    const guid = profilesOf(settings).find((profile) => profile.name?.toLowerCase() === config.defaultProfile!.toLowerCase())?.guid;
    result = setJsoncValue(result, ['defaultProfile'], guid ?? config.defaultProfile);
  }

  if (config.theme !== undefined) result = setJsoncValue(result, ['theme'], config.theme);
  if (config.copyOnSelect !== undefined) result = setJsoncValue(result, ['copyOnSelect'], config.copyOnSelect);

  for (const [key, value] of Object.entries(config.profileDefaults ?? {}) as Array<[keyof ProfileDefaults, JsonValue | undefined]>) {
    if (value !== undefined) {
      result = setJsoncValue(result, PROFILE_DEFAULT_PATHS[key], value);
    }
  }

  return result;
}

/** Removes the given parameters from settings.json, so Windows Terminal's defaults apply again */
export function removeTerminalSettings(text: string, config: TerminalSettings): string {
  let result = text;
  for (const key of ['defaultProfile', 'theme', 'copyOnSelect'] as const) {
    if (config[key] !== undefined) result = removeJsoncValue(result, [key]);
  }

  for (const key of Object.keys(config.profileDefaults ?? {}) as Array<keyof ProfileDefaults>) {
    result = removeJsoncValue(result, PROFILE_DEFAULT_PATHS[key]);
  }

  return result;
}
