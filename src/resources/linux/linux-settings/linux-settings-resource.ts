import isEqual from 'lodash.isequal';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  ExampleConfig,
  Plan,
  Resource,
  ResourceSettings,
  SpawnStatus,
  StatefulParameter,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import {
  COLOR_SCHEME,
  DOCK_KEYS,
  DOCK_SCHEMA,
  GSettingKey,
  GTK_THEME,
  GValue,
  INTERFACE_KEYS,
  KEYBOARD_KEYS,
  MOUSE_KEYS,
  TOUCHPAD_KEYS,
  appearanceFromColorScheme,
  colorSchemeFor,
  formatGVariant,
  gtkThemeFor,
  isGnomeDesktop,
  parseGVariant,
  usesMemoryBackend,
} from './gsettings.js';

const appearanceSchema = z.enum(['light', 'dark']).optional()
  .describe('Light or dark appearance (GNOME\'s Style setting). Codify also switches the GTK theme to its dark or light variant (ex: Yaru-dark) when one is installed, so older apps follow.');

const mouseSchema = z.object({
  naturalScrolling: z.boolean().optional()
    .describe('Scroll content in the natural direction (content follows the wheel like a touchscreen).'),
  acceleration: z.boolean().optional()
    .describe('Mouse acceleration. When false, the pointer moves at a fixed speed however fast the mouse moves (flat profile).'),
  speed: z.number().min(-1).max(1).optional()
    .describe('Pointer speed from -1 (slowest) to 1 (fastest). 0 is the GNOME default.'),
}).optional()
  .describe('Mouse settings.');

const touchpadSchema = z.object({
  naturalScrolling: z.boolean().optional()
    .describe('Scroll content in the natural direction (content follows your fingers).'),
  speed: z.number().min(-1).max(1).optional()
    .describe('Pointer speed from -1 (slowest) to 1 (fastest). 0 is the GNOME default.'),
  tapToClick: z.boolean().optional()
    .describe('Tap the touchpad to click instead of pressing it down.'),
  disableWhileTyping: z.boolean().optional()
    .describe('Ignore the touchpad while you type.'),
}).optional()
  .describe('Touchpad settings.');

const keyboardSchema = z.object({
  repeat: z.boolean().optional()
    .describe('Repeat a key while it is held down.'),
  repeatDelay: z.number().int().min(100).max(2000).optional()
    .describe('Milliseconds a key must be held before it starts repeating. GNOME defaults to 500.'),
  repeatInterval: z.number().int().min(5).max(500).optional()
    .describe('Milliseconds between repeats while a key is held. Lower is faster; GNOME defaults to 30.'),
}).optional()
  .describe('Keyboard settings.');

const interfaceSchema = z.object({
  clockFormat: z.enum(['12h', '24h']).optional()
    .describe('Clock format in the top bar.'),
  showSeconds: z.boolean().optional()
    .describe('Show seconds in the top bar clock.'),
  showWeekday: z.boolean().optional()
    .describe('Show the day of the week in the top bar clock.'),
  showBatteryPercentage: z.boolean().optional()
    .describe('Show the battery percentage next to the battery icon.'),
  hotCorners: z.boolean().optional()
    .describe('Open the Activities overview when the pointer hits the top left corner.'),
}).optional()
  .describe('Top bar and desktop settings.');

const dockSchema = z.object({
  position: z.enum(['left', 'bottom', 'right']).optional()
    .describe('Position of the dock on screen.'),
  iconSize: z.number().int().min(16).max(128).optional()
    .describe('Largest dock icon size in pixels (16 to 128).'),
  autohide: z.boolean().optional()
    .describe('Hide the dock when a window overlaps it ("Auto-hide the Dock" in Ubuntu\'s settings).'),
  showTrash: z.boolean().optional()
    .describe('Show the trash in the dock.'),
}).optional()
  .describe('Dock settings. Needs Ubuntu Dock or the Dash to Dock extension (Ubuntu ships it; plain GNOME has no dock settings).');

export const schema = z.object({
  appearance: appearanceSchema,
  mouse: mouseSchema,
  touchpad: touchpadSchema,
  keyboard: keyboardSchema,
  interface: interfaceSchema,
  dock: dockSchema,
}).meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/linux/linux-settings/README.md' })
  .describe('Sets common Linux desktop preferences on GNOME (Ubuntu, Fedora, Debian, Pop!_OS): light or dark appearance (dark mode), mouse, touchpad, keyboard repeat, top bar clock and the Ubuntu Dock, with gsettings.');

export type LinuxSettingsConfig = z.infer<typeof schema>;
type GroupKeys<T> = { [K in keyof T]-?: GSettingKey<NonNullable<T[K]>> };

// ---- gsettings access ----

async function ensureGsettings(): Promise<void> {
  const $ = getPty();
  const { status } = await $.spawnSafe('command -v gsettings');
  if (status === SpawnStatus.ERROR) {
    throw new Error('linux-settings needs the GNOME desktop: gsettings was not found.');
  }
}

async function readKey(schema: string, key: string): Promise<GValue | undefined> {
  const $ = getPty();
  const { data, status } = await $.spawnSafe(`gsettings get ${schema} ${key}`);
  if (status === SpawnStatus.ERROR) return undefined;
  return parseGVariant(data);
}

async function writeKey(schema: string, key: string, value: GValue): Promise<void> {
  const $ = getPty();
  const { data } = await $.spawn(`gsettings set ${schema} ${key} ${formatGVariant(value)}`);
  if (usesMemoryBackend(data)) {
    throw new Error('gsettings could not save the setting because there is no desktop session. Run Codify from a terminal inside your GNOME session.');
  }
}

async function resetKey(schema: string, key: string): Promise<void> {
  await getPty().spawnSafe(`gsettings reset ${schema} ${key}`);
}

async function schemaExists(schema: string): Promise<boolean> {
  const { status } = await getPty().spawnSafe(`gsettings list-keys ${schema}`);
  return status === SpawnStatus.SUCCESS;
}

let warnedAboutDesktop = false;
function warnIfNotGnome(): void {
  if (warnedAboutDesktop) return;
  warnedAboutDesktop = true;
  const desktop = process.env.XDG_CURRENT_DESKTOP;
  if (isGnomeDesktop(desktop) === false) {
    Utils.log(`linux-settings writes GNOME settings, but the current desktop is ${desktop}. They may have no effect here.`);
  }
}

// ---- One parameter per group of settings (mouse, touchpad, ...) ----

class GSettingsGroupParameter<T extends Record<string, unknown>> extends StatefulParameter<LinuxSettingsConfig, T> {
  constructor(
    private readonly keys: GroupKeys<T>,
    private readonly requiredSchema?: { schema: string; missing: string },
  ) {
    super();
  }

  override getSettings() { return { isEqual }; }

  async refresh(desired: T | null, _config: Partial<LinuxSettingsConfig>): Promise<T | null> {
    if (!desired) return null;
    const result: Record<string, unknown> = {};

    for (const name of Object.keys(desired)) {
      const setting = this.keys[name as keyof T];
      if (!setting) continue;

      const raw = await readKey(setting.schema, setting.key);
      const value = raw === undefined ? undefined : setting.read(raw);
      if (value !== undefined) result[name] = value;
    }

    return Object.keys(result).length > 0 ? result as T : null;
  }

  async add(value: T, _plan: Plan<LinuxSettingsConfig>): Promise<void> {
    await this.apply(value);
  }

  async modify(newValue: T, _previousValue: T, _plan: Plan<LinuxSettingsConfig>): Promise<void> {
    await this.apply(newValue);
  }

  async remove(value: T, _plan: Plan<LinuxSettingsConfig>): Promise<void> {
    for (const name of Object.keys(value)) {
      const setting = this.keys[name as keyof T];
      if (setting) await resetKey(setting.schema, setting.key);
    }
  }

  private async apply(value: T): Promise<void> {
    await ensureGsettings();
    warnIfNotGnome();

    if (this.requiredSchema && !(await schemaExists(this.requiredSchema.schema))) {
      throw new Error(this.requiredSchema.missing);
    }

    for (const [name, v] of Object.entries(value)) {
      const setting = this.keys[name as keyof T];
      if (!setting || v === undefined || v === null) continue;
      await writeKey(setting.schema, setting.key, setting.write(v as never));
    }
  }
}

// ---- Appearance ----

type Appearance = NonNullable<LinuxSettingsConfig['appearance']>;

const THEME_DIRS = [
  '/usr/share/themes',
  path.join(os.homedir(), '.themes'),
  path.join(os.homedir(), '.local', 'share', 'themes'),
];

function themeExists(name: string): boolean {
  return THEME_DIRS.some((dir) => existsSync(path.join(dir, name)));
}

class AppearanceParameter extends StatefulParameter<LinuxSettingsConfig, Appearance> {
  async refresh(desired: Appearance | null, _config: Partial<LinuxSettingsConfig>): Promise<Appearance | null> {
    if (!desired) return null;
    return appearanceFromColorScheme(await readKey(COLOR_SCHEME.schema, COLOR_SCHEME.key)) ?? null;
  }

  async add(value: Appearance, _plan: Plan<LinuxSettingsConfig>): Promise<void> {
    await this.apply(value);
  }

  async modify(newValue: Appearance, _previousValue: Appearance, _plan: Plan<LinuxSettingsConfig>): Promise<void> {
    await this.apply(newValue);
  }

  async remove(_value: Appearance, _plan: Plan<LinuxSettingsConfig>): Promise<void> {
    await this.apply('light');
  }

  private async apply(appearance: Appearance): Promise<void> {
    await ensureGsettings();
    warnIfNotGnome();

    await writeKey(COLOR_SCHEME.schema, COLOR_SCHEME.key, colorSchemeFor(appearance));

    // GTK 3 apps ignore color-scheme and follow the theme instead
    const theme = await readKey(GTK_THEME.schema, GTK_THEME.key);
    if (typeof theme === 'string') {
      const next = gtkThemeFor(theme, appearance === 'dark', themeExists);
      if (next) {
        await writeKey(GTK_THEME.schema, GTK_THEME.key, next);
      }
    }
  }
}

// ---- Resource ----

const defaultConfig: Partial<LinuxSettingsConfig> = {
  mouse: {},
  keyboard: {},
  touchpad: {},
};

const exampleCommonPrefs: ExampleConfig = {
  title: 'Dark mode and a faster keyboard on GNOME',
  description: 'Turn on dark mode, speed up key repeat, enable tap to click and show the battery percentage on a new Ubuntu or Fedora install.',
  configs: [{
    type: 'linux-settings',
    os: ['linux'],
    appearance: 'dark',
    keyboard: {
      repeatDelay: 250,
      repeatInterval: 20,
    },
    touchpad: {
      tapToClick: true,
      naturalScrolling: true,
    },
    interface: {
      clockFormat: '24h',
      showBatteryPercentage: true,
    },
  }],
};

const exampleUbuntuDock: ExampleConfig = {
  title: 'Ubuntu Dock at the bottom',
  description: 'Move the Ubuntu Dock to the bottom with smaller icons that hide when a window overlaps them, and turn off mouse acceleration.',
  configs: [{
    type: 'linux-settings',
    os: ['linux'],
    dock: {
      position: 'bottom',
      iconSize: 36,
      autohide: true,
      showTrash: false,
    },
    mouse: {
      acceleration: false,
    },
  }],
};

export class LinuxSettingsResource extends Resource<LinuxSettingsConfig> {
  getSettings(): ResourceSettings<LinuxSettingsConfig> {
    return {
      id: 'linux-settings',
      operatingSystems: [OS.Linux],
      schema,
      parameterSettings: {
        appearance: { stateful: new AppearanceParameter(), order: 1, primary: true },
        mouse: { stateful: new GSettingsGroupParameter(MOUSE_KEYS), order: 2, primary: true },
        touchpad: { stateful: new GSettingsGroupParameter(TOUCHPAD_KEYS), order: 3, primary: true },
        keyboard: { stateful: new GSettingsGroupParameter(KEYBOARD_KEYS), order: 4, primary: true },
        interface: { stateful: new GSettingsGroupParameter(INTERFACE_KEYS), order: 5 },
        dock: {
          stateful: new GSettingsGroupParameter(DOCK_KEYS, {
            schema: DOCK_SCHEMA,
            missing: 'The dock settings need Ubuntu Dock or the Dash to Dock GNOME extension, and neither is installed.',
          }),
          order: 6,
        },
      },
      destroy: {
        mode: 'never',
      },
      registry: {
        category: ResourceCategory.MACOS_SYSTEM,
        keywords: ['gnome', 'gsettings', 'ubuntu', 'fedora', 'dark-mode', 'theme', 'dock', 'touchpad', 'preferences'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleCommonPrefs,
          example2: exampleUbuntuDock,
        },
      },
    };
  }

  override async refresh(_parameters: Partial<LinuxSettingsConfig>): Promise<Partial<LinuxSettingsConfig> | null> {
    return {};
  }

  async create(): Promise<void> {}

  async destroy(): Promise<void> {}
}
