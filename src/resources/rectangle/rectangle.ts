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
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';

import { shellArg } from '../../utils/shell-escape.js';
import {
  DEFAULTS_KEY_REGEX,
  DefaultsValue,
  MappedParameter,
  PARAMETER_KEYS,
  RECTANGLE_APP_PATHS,
  RECTANGLE_DOMAIN,
  RESERVED_KEYS,
  defaultsArgs,
  fromDefaults,
  parseTypedValue,
  toDefaults,
} from './rectangle-utils.js';

export const schema = z.object({
  launchOnLogin: z.boolean().optional()
    .describe('Start Rectangle when you log in, so the shortcuts always work. Rectangle adds itself to your login items the next time it starts.'),
  shortcuts: z.enum(['recommended', 'spectacle']).optional()
    .describe('Which set of keyboard shortcuts to use: "recommended" (Rectangle\'s own: Control+Option+arrows for halves, Control+Option+Return to maximize) or "spectacle" (Option+Command+arrows, for people coming from Spectacle).'),
  dragToSnap: z.boolean().optional()
    .describe('Snap a window to a half, quarter or the full screen when you drag it to an edge or corner, like on Windows. On by default.'),
  gapSize: z.number().min(0).max(100).optional()
    .describe('Space in points between snapped windows and around the screen edges, e.g. 8. 0 (the default) puts windows edge to edge.'),
  hideMenuBarIcon: z.boolean().optional()
    .describe('Hide Rectangle\'s icon in the menu bar. Open Rectangle again from Applications to get to its settings.'),
  settings: z.record(z.string(), z.union([z.boolean(), z.number(), z.string()]).describe('true/false, a number or text.'))
    .superRefine((value, ctx) => {
      for (const key of Object.keys(value)) {
        if (!DEFAULTS_KEY_REGEX.test(key)) {
          ctx.addIssue({ code: 'custom', message: `"${key}" isn't a Rectangle preference name, e.g. subsequentExecutionMode` });
        } else if (RESERVED_KEYS.has(key)) {
          ctx.addIssue({ code: 'custom', message: `"${key}" has its own parameter: use launchOnLogin, shortcuts, dragToSnap, gapSize or hideMenuBarIcon` });
        }
      }
    })
    .optional()
    .describe('Rectangle\'s hidden preferences from its Terminal commands page, name to value, e.g. { "subsequentExecutionMode": 2, "almostMaximizeWidth": 0.9, "repeatedMaximizeRestoresPrevious": true }. Whole numbers are written as integers, others as floats. Preferences you don\'t list are kept.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/rectangle/README.md' })
  .describe('Installs Rectangle, the free window manager for macOS that snaps windows to halves, thirds and corners with keyboard shortcuts or by dragging them to a screen edge, and sets its shortcuts, gaps and preferences. macOS only.');

export type RectangleConfig = z.infer<typeof schema>;

const MAPPED = Object.keys(PARAMETER_KEYS) as MappedParameter[];

const defaultConfig: Partial<RectangleConfig> = {
  launchOnLogin: true,
  shortcuts: 'recommended',
  dragToSnap: true,
  settings: {},
};

const exampleWindowsLike: ExampleConfig = {
  title: 'Window snapping like on Windows',
  description: 'Install Rectangle with its recommended shortcuts, drag to snap, small gaps between windows, and start it at login.',
  configs: [{
    type: 'rectangle',
    launchOnLogin: true,
    shortcuts: 'recommended',
    dragToSnap: true,
    gapSize: 6,
    os: ['macOS'],
  }],
};

const exampleSpectacle: ExampleConfig = {
  title: 'Rectangle for Spectacle users',
  description: 'Use Spectacle\'s shortcuts, keep a repeated shortcut from cycling the window through sizes, and have a second Maximize restore the window.',
  configs: [{
    type: 'rectangle',
    shortcuts: 'spectacle',
    launchOnLogin: true,
    settings: {
      subsequentExecutionMode: 2,
      repeatedMaximizeRestoresPrevious: true,
    },
    os: ['macOS'],
  }],
};

export class RectangleResource extends Resource<RectangleConfig> {
  getSettings(): ResourceSettings<RectangleConfig> {
    return {
      id: 'rectangle',
      operatingSystems: [OS.Darwin],
      requires: { macOS: ['homebrew'] },
      schema,
      parameterSettings: {
        launchOnLogin: { type: 'boolean', canModify: true, primary: true },
        shortcuts: { type: 'string', canModify: true, primary: true },
        dragToSnap: { type: 'boolean', canModify: true },
        gapSize: { type: 'number', canModify: true, primary: true },
        hideMenuBarIcon: { type: 'boolean', canModify: true },
        settings: { type: 'object', canModify: true },
      },
      registry: {
        category: ResourceCategory.SYSTEM_DESKTOP,
        keywords: ['window-manager', 'window-snapping', 'tiling', 'spectacle', 'magnet', 'split-screen', 'keyboard-shortcuts', 'windows'],
        homepage: 'https://rectangleapp.com',
        defaultConfig,
        exampleConfigs: {
          example1: exampleWindowsLike,
          example2: exampleSpectacle,
        },
      },
    };
  }

  override async refresh(parameters: Partial<RectangleConfig>): Promise<Partial<RectangleConfig> | null> {
    if (!(await findApp())) {
      return null;
    }

    const result: Record<string, unknown> = {};
    for (const parameter of MAPPED) {
      if (parameters[parameter] === undefined) {
        continue;
      }

      // eslint-disable-next-line no-await-in-loop
      const value = fromDefaults(parameter, await readRaw(PARAMETER_KEYS[parameter]));
      if (value !== undefined) {
        result[parameter] = value;
      }
    }

    if (parameters.settings) {
      const settings: Record<string, DefaultsValue> = {};
      for (const key of Object.keys(parameters.settings)) {
        // eslint-disable-next-line no-await-in-loop
        const value = await readTyped(key);
        if (value !== undefined) {
          settings[key] = value;
        }
      }

      result.settings = settings;
    }

    return result as Partial<RectangleConfig>;
  }

  override async create(plan: CreatePlan<RectangleConfig>): Promise<void> {
    if (!(await findApp())) {
      await Utils.installViaPkgMgr('rectangle', { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW);
    }

    await writePreferences(plan.desiredConfig);
  }

  override async modify(_pc: ParameterChange<RectangleConfig>, plan: ModifyPlan<RectangleConfig>): Promise<void> {
    // Writing every preference again is cheap, and Rectangle only has to restart once
    await writePreferences(plan.desiredConfig);
  }

  override async destroy(plan: DestroyPlan<RectangleConfig>): Promise<void> {
    const $ = getPty();
    await $.spawnSafe('pkill -x Rectangle');

    const keys = [
      ...MAPPED.filter((p) => plan.currentConfig[p] !== undefined).map((p) => PARAMETER_KEYS[p]),
      ...Object.keys(plan.currentConfig.settings ?? {}),
    ];
    for (const key of keys) {
      // eslint-disable-next-line no-await-in-loop
      await $.spawnSafe(`defaults delete ${RECTANGLE_DOMAIN} ${shellArg(key)}`);
    }

    const uninstalled = await Utils.uninstallViaPkgMgr('rectangle', { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW);
    const app = await findApp();
    if (!uninstalled && app) {
      Utils.log(`Leaving ${app}: it wasn't installed with Homebrew. Drag it to the Trash to remove it.`);
    }
  }
}

async function findApp(): Promise<string | undefined> {
  for (const app of RECTANGLE_APP_PATHS) {
    // eslint-disable-next-line no-await-in-loop
    if (await fs.access(app).then(() => true, () => false)) {
      return app;
    }
  }

  return undefined;
}

async function readRaw(key: string): Promise<string | undefined> {
  const { data, status } = await getPty().spawnSafe(`defaults read ${RECTANGLE_DOMAIN} ${shellArg(key)}`);
  return status === SpawnStatus.SUCCESS ? data.trim().split(/\r?\n/).at(-1)?.trim() : undefined;
}

async function readTyped(key: string): Promise<DefaultsValue | undefined> {
  const $ = getPty();
  const type = await $.spawnSafe(`defaults read-type ${RECTANGLE_DOMAIN} ${shellArg(key)}`);
  if (type.status !== SpawnStatus.SUCCESS) {
    return undefined;
  }

  const raw = await $.spawnSafe(`defaults read ${RECTANGLE_DOMAIN} ${shellArg(key)}`);
  return raw.status === SpawnStatus.SUCCESS ? parseTypedValue(type.data, raw.data) : undefined;
}

/**
 * Rectangle reads its preferences when it starts, so a running Rectangle is quit first and opened again after.
 * One that isn't running picks them up the first time it's opened.
 */
async function writePreferences(config: Partial<RectangleConfig>): Promise<void> {
  const $ = getPty();
  const running = (await $.spawnSafe('pgrep -x Rectangle')).status === SpawnStatus.SUCCESS;
  if (running) {
    await $.spawnSafe('pkill -x Rectangle');
  }

  const writes: Array<[string, [string, string]]> = [];
  for (const parameter of MAPPED) {
    if (config[parameter] !== undefined) {
      writes.push([PARAMETER_KEYS[parameter], toDefaults(parameter, config[parameter])]);
    }
  }

  for (const [key, value] of Object.entries(config.settings ?? {})) {
    writes.push([key, defaultsArgs(value)]);
  }

  if (writes.length > 0) {
    Utils.log(`Writing Rectangle's preferences (${writes.map(([key]) => key).join(', ')}) to ~/Library/Preferences/${RECTANGLE_DOMAIN}.plist`);
  }

  for (const [key, [flag, value]] of writes) {
    // eslint-disable-next-line no-await-in-loop
    await $.spawn(`defaults write ${RECTANGLE_DOMAIN} ${shellArg(key)} ${flag} ${shellArg(value)}`);
  }

  if (running) {
    await $.spawnSafe('open -g -a Rectangle');
  }
}
