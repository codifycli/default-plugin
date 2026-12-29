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
import * as fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { runInstallScript } from '../../utils/download.js';
import { FileUtils } from '../../utils/file-utils.js';
import { shellArg } from '../../utils/shell-escape.js';
import { spawnToFile } from '../../utils/spawn-to-file.js';
import {
  DESKTOP_FILES,
  INSTALLER_URL,
  KittySettings,
  LINUX_APP_DIR,
  LINUX_BIN_DIR,
  LINUX_COMMANDS,
  MACOS_APP_PATHS,
  REPEATABLE_OR_OWN_KEYS,
  SETTING_KEY_REGEX,
  SINGLE_LINE_REGEX,
  THEME_FILE,
  THEME_REGEX,
  configPath,
  fixDesktopFile,
  isInstallerKitty,
  isOnlyBlock,
  parseBlock,
  renderBlock,
  replaceBlock,
} from './kitty-utils.js';

export const schema = z.object({
  theme: z.string().regex(THEME_REGEX).optional()
    .describe('A color theme from kitty\'s theme list (kitten themes shows them all), e.g. "Catppuccin-Mocha", "Tokyo Night", "Dracula" or "Gruvbox Dark". Codify saves it next to kitty.conf as codify-theme.conf.'),
  fontFamily: z.string().regex(SINGLE_LINE_REGEX).optional()
    .describe('The font for the terminal, by its family name, e.g. "JetBrainsMono Nerd Font" or "Fira Code". kitty list-fonts shows the names it can use.'),
  fontSize: z.number().min(4).max(100).optional()
    .describe('Font size in points, e.g. 14. kitty uses 11 when this is left out.'),
  settings: z.record(z.string(), z.string().regex(SINGLE_LINE_REGEX).describe('The option\'s value, as kitty.conf writes it.'))
    .superRefine((value, ctx) => {
      for (const key of Object.keys(value)) {
        if (!SETTING_KEY_REGEX.test(key)) {
          ctx.addIssue({ code: 'custom', message: `"${key}" isn't a kitty.conf option name: use lowercase words joined by underscores, e.g. background_opacity` });
        } else if (REPEATABLE_OR_OWN_KEYS.has(key)) {
          ctx.addIssue({ code: 'custom', message: `"${key}" can't go in settings: use fontFamily / fontSize for fonts, and extraConfig for options written more than once (map, symbol_map, include...)` });
        }
      }
    })
    .optional()
    .describe('More kitty.conf options, name to value, e.g. { "background_opacity": "0.95", "window_padding_width": "8", "hide_window_decorations": "titlebar-only", "cursor_shape": "beam" }. Options written more than once (map, symbol_map, include) go in extraConfig.'),
  extraConfig: z.string().optional()
    .describe('More kitty.conf lines, written as is at the end of Codify\'s block, e.g. "map ctrl+shift+enter new_window_with_cwd\\nmap ctrl+shift+t new_tab_with_cwd".')
    .meta({ title: 'Extra config' }),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/kitty/README.md' })
  .describe('Installs kitty, the fast GPU accelerated terminal app for macOS and Linux with tabs, split windows and ligatures, and sets its color theme, font and kitty.conf options.');

export type KittyConfig = z.infer<typeof schema>;

const SETTINGS = ['theme', 'fontFamily', 'fontSize', 'settings', 'extraConfig'] as const;

const defaultConfig: Partial<KittyConfig> = {
  fontSize: 13,
  settings: {},
};

const exampleThemed: ExampleConfig = {
  title: 'kitty with a theme and a bigger font',
  description: 'Install kitty with the Catppuccin Mocha colors, 14 point text, a little padding around the text and a blinking bar cursor.',
  configs: [{
    type: 'kitty',
    theme: 'Catppuccin-Mocha',
    fontSize: 14,
    settings: {
      window_padding_width: '8',
      cursor_shape: 'beam',
      enabled_layouts: 'splits,stack',
    },
  }],
};

const exampleNerdFont: ExampleConfig = {
  title: 'kitty with a Nerd Font and Starship',
  description: 'Install JetBrains Mono Nerd Font, use it in kitty with the Tokyo Night theme and shortcuts that open tabs and windows in the current folder, and add the Starship prompt whose icons need the font.',
  configs: [
    { type: 'nerd-fonts', fonts: ['JetBrainsMono'] },
    {
      type: 'kitty',
      theme: 'Tokyo Night',
      fontFamily: 'JetBrainsMono Nerd Font',
      fontSize: 13,
      extraConfig: 'map ctrl+shift+enter new_window_with_cwd\nmap ctrl+shift+t new_tab_with_cwd',
      dependsOn: ['nerd-fonts'],
    },
    { type: 'starship' },
  ],
};

export class KittyResource extends Resource<KittyConfig> {
  getSettings(): ResourceSettings<KittyConfig> {
    return {
      id: 'kitty',
      operatingSystems: [OS.Darwin, OS.Linux],
      requires: { macOS: ['homebrew'], linux: ['curl'] },
      schema,
      parameterSettings: {
        theme: { type: 'string', canModify: true, primary: true },
        fontFamily: { type: 'string', canModify: true, primary: true },
        fontSize: { type: 'number', canModify: true, primary: true },
        // The block in kitty.conf is Codify's, so an option taken out of the list is removed from it
        settings: { type: 'object', canModify: true, filterInStatelessMode: false },
        extraConfig: { type: 'string', canModify: true },
      },
      registry: {
        category: ResourceCategory.SHELL_FILES,
        keywords: ['terminal', 'terminal-emulator', 'kitty-conf', 'gpu', 'theme', 'font', 'ligatures', 'splits', 'tabs'],
        homepage: 'https://sw.kovidgoyal.net/kitty/',
        alternatives: ['iterm2'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleThemed,
          example2: exampleNerdFont,
        },
      },
    };
  }

  override async refresh(): Promise<Partial<KittyConfig> | null> {
    if (!(await isInstalled())) {
      return null;
    }

    const file = kittyConfPath();
    const contents = (await FileUtils.fileExists(file)) ? await fs.readFile(file, 'utf8') : '';
    return parseBlock(contents) as Partial<KittyConfig>;
  }

  override async create(plan: CreatePlan<KittyConfig>): Promise<void> {
    if (!(await isInstalled())) {
      await (Utils.isMacOS()
        ? Utils.installViaPkgMgr('kitty', { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW)
        : installLinux());
    }

    await writeSettings(plan.desiredConfig);
  }

  override async modify(_pc: ParameterChange<KittyConfig>, plan: ModifyPlan<KittyConfig>): Promise<void> {
    // The whole block is written from the config, so one write covers every change
    await writeSettings(plan.desiredConfig);
  }

  override async destroy(_plan: DestroyPlan<KittyConfig>): Promise<void> {
    const file = kittyConfPath();
    if (await FileUtils.fileExists(file)) {
      const contents = await fs.readFile(file, 'utf8');
      if (isOnlyBlock(contents)) {
        Utils.log(`Removing ${file}: it only held Codify's kitty settings`);
        await fs.rm(file);
      } else {
        Utils.log(`Removing Codify's kitty settings from ${file}. Your own lines are kept.`);
        await fs.writeFile(file, replaceBlock(contents, null));
      }
    }

    await fs.rm(path.join(path.dirname(file), THEME_FILE), { force: true });

    await (Utils.isMacOS() ? uninstallMacOS() : uninstallLinux());
  }
}

function kittyConfPath(): string {
  return configPath(os.homedir(), (f) => fsSync.existsSync(f), { KITTY_CONFIG_DIRECTORY: process.env.KITTY_CONFIG_DIRECTORY, XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME }, Utils.isMacOS());
}

async function isInstalled(): Promise<boolean> {
  if ((await getPty().spawnSafe('which kitty')).status === SpawnStatus.SUCCESS) {
    return true;
  }

  const apps = Utils.isMacOS() ? MACOS_APP_PATHS : [path.join(os.homedir(), LINUX_APP_DIR)];
  for (const app of apps) {
    // eslint-disable-next-line no-await-in-loop
    if (await FileUtils.dirExists(app)) {
      return true;
    }
  }

  return false;
}

async function writeSettings(config: Partial<KittyConfig>): Promise<void> {
  const file = kittyConfPath();
  const settings: KittySettings = {};
  for (const key of SETTINGS) {
    if (config[key] !== undefined) {
      (settings as Record<string, unknown>)[key] = config[key];
    }
  }

  await fs.mkdir(path.dirname(file), { recursive: true });
  const themeFile = path.join(path.dirname(file), THEME_FILE);
  if (settings.theme) {
    await writeTheme(settings.theme, themeFile);
  } else {
    await fs.rm(themeFile, { force: true });
  }

  const contents = (await FileUtils.fileExists(file)) ? await fs.readFile(file, 'utf8') : '';
  const updated = replaceBlock(contents, renderBlock(settings));
  if (updated !== contents) {
    Utils.log(`Writing Codify's kitty settings to ${file}`);
    await fs.writeFile(file, updated);
  }

  // Open kitty windows reload kitty.conf when they get SIGUSR1. Without one running there is nothing to reload.
  await getPty().spawnSafe('pkill -USR1 -x kitty');
}

/** kitten themes downloads kitty's theme collection (cached for a day) and prints the theme's colors */
async function writeTheme(theme: string, themeFile: string): Promise<void> {
  const { data, status } = await spawnToFile(`kitten themes --dump-theme ${shellArg(theme)}`, { interactive: true });
  if (status !== SpawnStatus.SUCCESS || !data.trim()) {
    throw new Error(`kitty has no theme named "${theme}". Run kitten themes to see the list, and use the name as it shows there (e.g. "Catppuccin-Mocha").`);
  }

  await fs.writeFile(themeFile, `${data.trim()}\n`);
}

async function commandExists(command: string): Promise<boolean> {
  return (await getPty().spawnSafe(`command -v ${command}`, { interactive: true })).status === SpawnStatus.SUCCESS;
}

/**
 * kitty's own installer, which puts the newest release in ~/.local/kitty.app (the distributions' packages are often
 * far behind). Then the steps kitty's docs give for the desktop: the commands on PATH and its .desktop files.
 */
async function installLinux(): Promise<void> {
  const $ = getPty();
  // The installer unpacks a .txz
  if (!(await commandExists('xz'))) {
    await Utils.installViaPkgMgr('xz-utils', {
      [PackageManager.DNF]: { packageName: 'xz' },
      [PackageManager.YUM]: { packageName: 'xz' },
      [PackageManager.PACMAN]: { packageName: 'xz' },
    });
  }

  await runInstallScript(INSTALLER_URL, { args: ['launch=n'] });

  const appDir = path.join(os.homedir(), LINUX_APP_DIR);
  for (const command of LINUX_COMMANDS) {
    // eslint-disable-next-line no-await-in-loop
    await $.spawn(`ln -sf ${shellArg(path.join(appDir, 'bin', command))} ${shellArg(path.join(LINUX_BIN_DIR, command))}`, { requiresRoot: true });
  }

  const applications = path.join(os.homedir(), '.local', 'share', 'applications');
  await fs.mkdir(applications, { recursive: true });
  for (const desktopFile of DESKTOP_FILES) {
    const source = path.join(appDir, 'share', 'applications', desktopFile);
    // eslint-disable-next-line no-await-in-loop
    if (await FileUtils.fileExists(source)) {
      // eslint-disable-next-line no-await-in-loop
      await fs.writeFile(path.join(applications, desktopFile), fixDesktopFile(await fs.readFile(source, 'utf8'), appDir));
    }
  }

  Utils.log(`Installed kitty in ${appDir}, linked kitty and kitten into ${LINUX_BIN_DIR} and added kitty to your app launcher (~/.local/share/applications)`);
}

async function uninstallMacOS(): Promise<void> {
  const uninstalled = await Utils.uninstallViaPkgMgr('kitty', { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW);
  const app = MACOS_APP_PATHS.find((p) => fsSync.existsSync(p));
  if (!uninstalled && app) {
    Utils.log(`Leaving ${app}: it wasn't installed with Homebrew. Drag it to the Trash to remove it.`);
  }
}

async function uninstallLinux(): Promise<void> {
  const $ = getPty();
  const home = os.homedir();
  const appDir = path.join(home, LINUX_APP_DIR);

  for (const command of LINUX_COMMANDS) {
    const link = path.join(LINUX_BIN_DIR, command);
    // eslint-disable-next-line no-await-in-loop
    const target = await fs.realpath(link).catch(() => '');
    if (target && isInstallerKitty(target, home)) {
      // eslint-disable-next-line no-await-in-loop
      await $.spawn(`rm -f ${shellArg(link)}`, { requiresRoot: true });
    }
  }

  for (const desktopFile of DESKTOP_FILES) {
    // eslint-disable-next-line no-await-in-loop
    await fs.rm(path.join(home, '.local', 'share', 'applications', desktopFile), { force: true });
  }

  if (await FileUtils.dirExists(appDir)) {
    await fs.rm(appDir, { force: true, recursive: true });
  }

  const { data, status } = await $.spawnSafe('command -v kitty', { interactive: true });
  if (status === SpawnStatus.SUCCESS && data.trim()) {
    Utils.log(`Leaving ${data.trim().split('\n').at(-1)!.trim()}: that kitty was installed by something other than Codify (your package manager). Remove it the way you installed it.`);
  }
}
