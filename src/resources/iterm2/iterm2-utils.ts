import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';

export const ITERM2_DOMAIN = 'com.googlecode.iterm2';
export const ITERM2_APP_PATHS = ['/Applications/iTerm.app', path.join(os.homedir(), 'Applications', 'iTerm.app')];
export const DYNAMIC_PROFILES_DIR = path.join(os.homedir(), 'Library', 'Application Support', 'iTerm2', 'DynamicProfiles');
/** iTerm2 loads every file in DynamicProfiles: Codify only writes this one */
export const CODIFY_PROFILES_FILE = path.join(DYNAMIC_PROFILES_DIR, 'codify.json');
export const DEFAULT_FONT = 'Menlo-Regular';
export const DEFAULT_FONT_SIZE = 13;

export interface Iterm2Profile {
  columns?: number;
  command?: string;
  font?: string;
  fontSize?: number;
  name: string;
  optionKeyAsMeta?: boolean;
  rows?: number;
  unlimitedScrollback?: boolean;
  workingDirectory?: string;
}

type DynamicProfile = Record<string, unknown>;

/**
 * A profile's Guid, made from its name so it stays the same between applies (the default profile is stored by Guid).
 * Shaped like a UUID, the way iTerm2 writes its own.
 */
export function profileGuid(name: string): string {
  const hex = createHash('sha1').update(`codify-iterm2-profile:${name}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`.toUpperCase();
}

/** "Normal Font" is the font's PostScript name and its size: "JetBrainsMonoNF-Regular 14" */
export function parseNormalFont(value: unknown): { font: string; fontSize: number } | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }

  const match = /^(.+)\s+(\d+(?:\.\d+)?)$/.exec(value.trim());
  return match ? { font: match[1], fontSize: Number(match[2]) } : undefined;
}

/** A profile as iTerm2's Dynamic Profiles format writes it. Keys left out come from the parent profile. */
export function toDynamicProfile(profile: Iterm2Profile): DynamicProfile {
  const result: DynamicProfile = {
    Name: profile.name,
    Guid: profileGuid(profile.name),
    // Settings the profile doesn't set come from iTerm2's own "Default" profile
    'Dynamic Profile Parent Name': 'Default',
  };

  if (profile.font !== undefined || profile.fontSize !== undefined) {
    result['Normal Font'] = `${profile.font ?? DEFAULT_FONT} ${profile.fontSize ?? DEFAULT_FONT_SIZE}`;
  }

  if (profile.workingDirectory !== undefined) {
    result['Custom Directory'] = 'Yes';
    result['Working Directory'] = profile.workingDirectory;
  }

  if (profile.command !== undefined) {
    result['Custom Command'] = 'Yes';
    result.Command = profile.command;
  }

  if (profile.optionKeyAsMeta !== undefined) {
    // 2 is "Esc+": the Option keys send Meta, for word jumps (Option+arrows) and Alt shortcuts. 0 types special characters.
    result['Option Key Sends'] = profile.optionKeyAsMeta ? 2 : 0;
    result['Right Option Key Sends'] = profile.optionKeyAsMeta ? 2 : 0;
  }

  if (profile.unlimitedScrollback !== undefined) {
    result['Unlimited Scrollback'] = profile.unlimitedScrollback;
  }

  if (profile.columns !== undefined) {
    result.Columns = profile.columns;
  }

  if (profile.rows !== undefined) {
    result.Rows = profile.rows;
  }

  return result;
}

/** Reads a profile back from the Dynamic Profiles file. Only the keys the desired profile sets are compared. */
export function fromDynamicProfile(entry: DynamicProfile): Iterm2Profile | undefined {
  if (typeof entry.Name !== 'string') {
    return undefined;
  }

  const profile: Iterm2Profile = { name: entry.Name };
  const font = parseNormalFont(entry['Normal Font']);
  if (font) {
    profile.font = font.font;
    profile.fontSize = font.fontSize;
  }

  if (entry['Custom Directory'] === 'Yes' && typeof entry['Working Directory'] === 'string') {
    profile.workingDirectory = entry['Working Directory'];
  }

  if (entry['Custom Command'] === 'Yes' && typeof entry.Command === 'string') {
    profile.command = entry.Command;
  }

  if (typeof entry['Option Key Sends'] === 'number') {
    profile.optionKeyAsMeta = entry['Option Key Sends'] === 2;
  }

  if (typeof entry['Unlimited Scrollback'] === 'boolean') {
    profile.unlimitedScrollback = entry['Unlimited Scrollback'];
  }

  if (typeof entry.Columns === 'number') {
    profile.columns = entry.Columns;
  }

  if (typeof entry.Rows === 'number') {
    profile.rows = entry.Rows;
  }

  return profile;
}

export function profilesFile(profiles: Iterm2Profile[]): string {
  return `${JSON.stringify({ Profiles: profiles.map((p) => toDynamicProfile(p)) }, null, 2)}\n`;
}

export function parseProfilesFile(contents: string): Iterm2Profile[] | undefined {
  try {
    const parsed = JSON.parse(contents) as { Profiles?: unknown };
    if (!Array.isArray(parsed?.Profiles)) {
      return undefined;
    }

    return parsed.Profiles
      .map((entry) => (entry && typeof entry === 'object' ? fromDynamicProfile(entry as DynamicProfile) : undefined))
      .filter((p): p is Iterm2Profile => Boolean(p));
  } catch {
    return undefined;
  }
}

/**
 * The profile as the config wrote it: only the keys the desired profile sets, with the font filled in the way
 * toDynamicProfile writes it (a profile that only sets the size gets Menlo).
 */
export function normalizeProfile(profile: Iterm2Profile): Iterm2Profile {
  const normalized = fromDynamicProfile(toDynamicProfile(profile))!;
  return normalized;
}

export function isProfileEqual(desired: Iterm2Profile, current: Iterm2Profile): boolean {
  const a = normalizeProfile(desired);
  const keys = new Set([...Object.keys(a), ...Object.keys(current)]) as Set<keyof Iterm2Profile>;
  return [...keys].every((key) => a[key] === current[key]);
}
