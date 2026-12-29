import os from 'node:os';
import path from 'node:path';

export const RECTANGLE_DOMAIN = 'com.knollsoft.Rectangle';
export const RECTANGLE_APP_PATHS = ['/Applications/Rectangle.app', path.join(os.homedir(), 'Applications', 'Rectangle.app')];

/** A defaults key: letters and digits, the way Rectangle names its preferences (gapSize, todoMode) */
export const DEFAULTS_KEY_REGEX = /^[A-Za-z][\w.]*$/;

export type DefaultsValue = boolean | number | string;

export interface RectangleSettings {
  dragToSnap?: boolean;
  gapSize?: number;
  hideMenuBarIcon?: boolean;
  launchOnLogin?: boolean;
  settings?: Record<string, DefaultsValue>;
  shortcuts?: 'recommended' | 'spectacle';
}

/** The parameters that map to one Rectangle preference, and how their values are stored */
export const PARAMETER_KEYS = {
  launchOnLogin: 'launchOnLogin',
  shortcuts: 'alternateDefaultShortcuts',
  dragToSnap: 'windowSnapping',
  gapSize: 'gapSize',
  hideMenuBarIcon: 'hideMenubarIcon',
} as const;

export type MappedParameter = keyof typeof PARAMETER_KEYS;

/** Keys of `settings` that have their own parameter */
export const RESERVED_KEYS = new Set<string>(Object.values(PARAMETER_KEYS));

/** The `defaults write` type flag and value for a value */
export function defaultsArgs(value: DefaultsValue, forceFloat = false): [string, string] {
  if (typeof value === 'boolean') {
    return ['-bool', value ? 'true' : 'false'];
  }

  if (typeof value === 'number') {
    return [Number.isInteger(value) && !forceFloat ? '-int' : '-float', String(value)];
  }

  return ['-string', value];
}

/** A parameter's value as Rectangle stores it */
export function toDefaults(parameter: MappedParameter, value: unknown): [string, string] {
  switch (parameter) {
    case 'shortcuts': {
      // true is Rectangle's recommended shortcuts, false Spectacle's
      return defaultsArgs(value === 'recommended');
    }

    case 'dragToSnap': {
      // An optional bool stored as an int: 1 on, 2 off (0 is unset)
      return ['-int', value ? '1' : '2'];
    }

    case 'gapSize': {
      return defaultsArgs(value as number, true);
    }

    default: {
      return defaultsArgs(value as boolean);
    }
  }
}

/** Reads `defaults read` output back into the parameter's value, or undefined when it isn't set */
export function fromDefaults(parameter: MappedParameter, raw: string | undefined): unknown {
  if (raw === undefined) {
    return undefined;
  }

  switch (parameter) {
    case 'shortcuts': {
      return raw === '1' ? 'recommended' : 'spectacle';
    }

    case 'dragToSnap': {
      return raw === '0' ? undefined : raw === '1';
    }

    case 'gapSize': {
      return Number(raw);
    }

    default: {
      return raw === '1';
    }
  }
}

/** Parses `defaults read-type` ("Type is boolean") and `defaults read` output into a value */
export function parseTypedValue(typeOutput: string, raw: string): DefaultsValue | undefined {
  const type = /Type is (\w+)/.exec(typeOutput)?.[1];
  switch (type) {
    case 'boolean': {
      return raw.trim() === '1';
    }

    case 'integer':
    case 'float': {
      return Number(raw.trim());
    }

    case 'string': {
      return raw.replace(/\r?\n$/, '');
    }

    default: {
      return undefined;
    }
  }
}
