/**
 * Pure helpers for GNOME's gsettings: parsing `gsettings get` output, building `gsettings set` values and mapping
 * Codify settings to GNOME keys. No system calls, so they are unit tested.
 */

/** Parses the GVariant text printed by `gsettings get`: 'text', true, 42, uint32 42, 0.5, @as [] ... */
export function parseGVariant(raw: string): boolean | number | string | undefined {
  const value = raw.trim();
  if (value === '') return undefined;
  if (value === 'true') return true;
  if (value === 'false') return false;

  const number = value.replace(/^(?:u?int(?:16|32|64)|byte|double)\s+/, '');
  if (/^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(number)) {
    return Number(number);
  }

  const quoted = value.match(/^'((?:[^'\\]|\\.)*)'$/) ?? value.match(/^"((?:[^"\\]|\\.)*)"$/);
  if (quoted) {
    return quoted[1].replaceAll(/\\(.)/g, '$1');
  }

  return undefined;
}

/** The value argument of `gsettings set`, quoted for the shell. Strings are GVariant strings ('text'). */
export function formatGVariant(value: boolean | number | string): string {
  if (typeof value === 'boolean' || typeof value === 'number') {
    return String(value);
  }

  // GVariant string inside a double quoted shell argument. Values come from schema enums, but escape anyway.
  const gvariant = `'${value.replaceAll('\\', '\\\\').replaceAll('\'', '\\\'')}'`;
  return `"${gvariant.replaceAll(/(["$`\\])/g, '\\$1')}"`;
}

/** gsettings falls back to an in-memory store (and saves nothing) when there is no desktop session. */
export function usesMemoryBackend(output: string): boolean {
  return /memory['’]? GSettings backend/i.test(output);
}

/** True for desktops that read GNOME's settings (GNOME, Ubuntu's GNOME session, Unity, Pop!_OS). */
export function isGnomeDesktop(xdgCurrentDesktop: string | undefined): boolean | undefined {
  if (!xdgCurrentDesktop) return undefined;
  return xdgCurrentDesktop
    .split(':')
    .some((name) => /^(gnome|gnome-classic|gnome-flashback|ubuntu|unity|pop|zorin)$/i.test(name.trim()));
}

/**
 * The GTK theme to switch to so older (GTK 3) apps follow the appearance: Yaru <-> Yaru-dark, Adwaita <-> Adwaita-dark.
 * Returns null when the theme should stay (already the right variant, or no matching variant is installed).
 */
export function gtkThemeFor(current: string, dark: boolean, themeExists: (name: string) => boolean): string | null {
  const isDark = /-dark$/i.test(current);

  if (dark) {
    if (isDark) return null;
    const candidate = `${current}-dark`;
    return themeExists(candidate) ? candidate : null;
  }

  if (!isDark) return null;
  const candidate = current.slice(0, -'-dark'.length);
  // Adwaita is built into GTK, so it has no folder in /usr/share/themes
  return candidate === 'Adwaita' || themeExists(candidate) ? candidate : null;
}

export type GValue = boolean | number | string;

/** One Codify setting stored in one GNOME key. */
export interface GSettingKey<V> {
  schema: string;
  key: string;
  read(value: GValue): V | undefined;
  write(value: V): GValue;
}

export const boolKey = (schema: string, key: string, invert = false): GSettingKey<boolean> => ({
  schema,
  key,
  read: (value) => (typeof value === 'boolean' ? value !== invert : undefined),
  write: (value) => value !== invert,
});

export const numberKey = (schema: string, key: string): GSettingKey<number> => ({
  schema,
  key,
  read: (value) => (typeof value === 'number' ? value : undefined),
  write: (value) => value,
});

/** A string key whose GNOME values have other names in Codify (ex: 'LEFT' -> 'left'). */
export const enumKey = <V extends string>(schema: string, key: string, values: Record<V, string>): GSettingKey<V> => ({
  schema,
  key,
  read(value) {
    if (typeof value !== 'string') return undefined;
    const match = Object.entries(values).find(([, gnome]) => gnome === value);
    return match?.[0] as V | undefined;
  },
  write: (value) => values[value],
});

const MOUSE = 'org.gnome.desktop.peripherals.mouse';
const TOUCHPAD = 'org.gnome.desktop.peripherals.touchpad';
const KEYBOARD = 'org.gnome.desktop.peripherals.keyboard';
const INTERFACE = 'org.gnome.desktop.interface';
export const DOCK_SCHEMA = 'org.gnome.shell.extensions.dash-to-dock';

export const MOUSE_KEYS = {
  naturalScrolling: boolKey(MOUSE, 'natural-scroll'),
  acceleration: {
    schema: MOUSE,
    key: 'accel-profile',
    // 'default' lets the device decide, which is adaptive (accelerated) for mice
    read: (value) => (typeof value === 'string' ? value !== 'flat' : undefined),
    write: (value) => (value ? 'adaptive' : 'flat'),
  } as GSettingKey<boolean>,
  speed: numberKey(MOUSE, 'speed'),
};

export const TOUCHPAD_KEYS = {
  naturalScrolling: boolKey(TOUCHPAD, 'natural-scroll'),
  speed: numberKey(TOUCHPAD, 'speed'),
  tapToClick: boolKey(TOUCHPAD, 'tap-to-click'),
  disableWhileTyping: boolKey(TOUCHPAD, 'disable-while-typing'),
};

export const KEYBOARD_KEYS = {
  repeat: boolKey(KEYBOARD, 'repeat'),
  repeatDelay: numberKey(KEYBOARD, 'delay'),
  repeatInterval: numberKey(KEYBOARD, 'repeat-interval'),
};

export const INTERFACE_KEYS = {
  clockFormat: enumKey(INTERFACE, 'clock-format', { '12h': '12h', '24h': '24h' }),
  showSeconds: boolKey(INTERFACE, 'clock-show-seconds'),
  showWeekday: boolKey(INTERFACE, 'clock-show-weekday'),
  showBatteryPercentage: boolKey(INTERFACE, 'show-battery-percentage'),
  hotCorners: boolKey(INTERFACE, 'enable-hot-corners'),
};

export const DOCK_KEYS = {
  position: enumKey(DOCK_SCHEMA, 'dock-position', { bottom: 'BOTTOM', left: 'LEFT', right: 'RIGHT' }),
  iconSize: numberKey(DOCK_SCHEMA, 'dash-max-icon-size'),
  // "Auto-hide the Dock" in Ubuntu's settings turns off dock-fixed
  autohide: boolKey(DOCK_SCHEMA, 'dock-fixed', true),
  showTrash: boolKey(DOCK_SCHEMA, 'show-trash'),
};

export const COLOR_SCHEME = { schema: INTERFACE, key: 'color-scheme' };
export const GTK_THEME = { schema: INTERFACE, key: 'gtk-theme' };

/** color-scheme: 'prefer-dark' is dark; 'default' and 'prefer-light' are light. */
export function appearanceFromColorScheme(value: GValue | undefined): 'dark' | 'light' | undefined {
  if (typeof value !== 'string') return undefined;
  return value === 'prefer-dark' ? 'dark' : 'light';
}

export function colorSchemeFor(appearance: 'dark' | 'light'): string {
  return appearance === 'dark' ? 'prefer-dark' : 'default';
}
