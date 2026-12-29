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

import { FileUtils } from '../../utils/file-utils.js';
import { keepingPaths } from '../../utils/keep-paths.js';
import {
  FEDORA_COPR,
  GhosttySettings,
  MACOS_APP_PATHS,
  REPEATABLE_OR_OWN_KEYS,
  SETTING_KEY_REGEX,
  SINGLE_LINE_REGEX,
  SNAP_BINARY,
  configPath,
  hasAptCandidate,
  isOnlyBlock,
  parseBlock,
  renderBlock,
  replaceBlock,
} from './ghostty-utils.js';

/** A theme name as `ghostty +list-themes` shows it, or a light and dark pair (light:Rose Pine Dawn,dark:Rose Pine) */
const THEME_REGEX = /^[\w ()+,.:-]+$/;

export const schema = z.object({
  theme: z.string().regex(THEME_REGEX).optional()
    .describe('A color theme built into Ghostty (ghostty +list-themes shows them all), e.g. "Catppuccin Mocha", "TokyoNight" or "Dracula". Use "light:Rose Pine Dawn,dark:Rose Pine" to follow the system\'s light and dark mode.'),
  fontFamily: z.string().regex(SINGLE_LINE_REGEX).optional()
    .describe('The font for the terminal, by its family name, e.g. "JetBrainsMono Nerd Font" or "Fira Code". ghostty +list-fonts shows the names it can use. Ghostty uses JetBrains Mono when this is left out.'),
  fontSize: z.number().min(4).max(100).optional()
    .describe('Font size in points, e.g. 14.'),
  settings: z.record(z.string(), z.string().regex(SINGLE_LINE_REGEX).describe('The option\'s value, as the config file writes it.'))
    .superRefine((value, ctx) => {
      for (const key of Object.keys(value)) {
        if (!SETTING_KEY_REGEX.test(key)) {
          ctx.addIssue({ code: 'custom', message: `"${key}" isn't a Ghostty option name: use lowercase words joined by dashes, e.g. background-opacity` });
        } else if (REPEATABLE_OR_OWN_KEYS.has(key)) {
          ctx.addIssue({ code: 'custom', message: `"${key}" can't go in settings: use theme / fontFamily / fontSize for those, and extraConfig for options written more than once (keybind, palette, font-feature...)` });
        }
      }
    })
    .optional()
    .describe('More Ghostty options, name to value, e.g. { "background-opacity": "0.95", "window-padding-x": "8", "cursor-style": "bar", "macos-option-as-alt": "true" }. Options written more than once (keybind, palette, font-feature) go in extraConfig.'),
  extraConfig: z.string().optional()
    .describe('More config lines, written as is at the end of Codify\'s block, e.g. "keybind = global:cmd+grave_accent=toggle_quick_terminal\\nkeybind = ctrl+shift+t=new_tab".')
    .meta({ title: 'Extra config' }),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/ghostty/README.md' })
  .describe('Installs Ghostty, the fast, native terminal app for macOS and Linux made by Mitchell Hashimoto, and sets its color theme, font and config options.');

export type GhosttyConfig = z.infer<typeof schema>;

const SETTINGS = ['theme', 'fontFamily', 'fontSize', 'settings', 'extraConfig'] as const;

const defaultConfig: Partial<GhosttyConfig> = {
  fontSize: 13,
  settings: {},
};

const exampleThemed: ExampleConfig = {
  title: 'Ghostty with a theme and a bigger font',
  description: 'Install Ghostty with the Catppuccin Mocha colors, 14 point text, some padding around the text and a bar cursor.',
  configs: [{
    type: 'ghostty',
    theme: 'Catppuccin Mocha',
    fontSize: 14,
    settings: {
      'window-padding-x': '8',
      'window-padding-y': '8',
      'cursor-style': 'bar',
    },
  }],
};

const exampleQuickTerminal: ExampleConfig = {
  title: 'Ghostty with a Nerd Font and a drop down terminal',
  description: 'Install JetBrains Mono Nerd Font and use it in Ghostty, follow the system\'s light and dark mode, and open a terminal from anywhere with Cmd+` on a Mac.',
  configs: [
    { type: 'nerd-fonts', fonts: ['JetBrainsMono'] },
    {
      type: 'ghostty',
      theme: 'light:Rose Pine Dawn,dark:Rose Pine',
      fontFamily: 'JetBrainsMono Nerd Font',
      fontSize: 13,
      extraConfig: 'keybind = global:cmd+grave_accent=toggle_quick_terminal',
      dependsOn: ['nerd-fonts'],
    },
    { type: 'starship' },
  ],
};

export class GhosttyResource extends Resource<GhosttyConfig> {
  getSettings(): ResourceSettings<GhosttyConfig> {
    return {
      id: 'ghostty',
      operatingSystems: [OS.Darwin, OS.Linux],
      requires: { macOS: ['homebrew'] },
      schema,
      parameterSettings: {
        theme: { type: 'string', canModify: true, primary: true },
        fontFamily: { type: 'string', canModify: true, primary: true },
        fontSize: { type: 'number', canModify: true, primary: true },
        // The block in the config is Codify's, so an option taken out of the list is removed from it
        settings: { type: 'object', canModify: true, filterInStatelessMode: false },
        extraConfig: { type: 'string', canModify: true },
      },
      registry: {
        category: ResourceCategory.SHELL_FILES,
        keywords: ['terminal', 'terminal-emulator', 'gpu', 'theme', 'font', 'quick-terminal', 'splits', 'tabs', 'mitchellh'],
        homepage: 'https://ghostty.org',
        alternatives: ['kitty', 'iterm2'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleThemed,
          example2: exampleQuickTerminal,
        },
      },
    };
  }

  override async refresh(): Promise<Partial<GhosttyConfig> | null> {
    if (!(await isInstalled())) {
      return null;
    }

    const file = ghosttyConfigPath();
    const contents = (await FileUtils.fileExists(file)) ? await fs.readFile(file, 'utf8') : '';
    return parseBlock(contents) as Partial<GhosttyConfig>;
  }

  override async create(plan: CreatePlan<GhosttyConfig>): Promise<void> {
    if (!(await isInstalled())) {
      await (Utils.isMacOS()
        ? Utils.installViaPkgMgr('ghostty', { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW)
        : installLinux());
    }

    await writeSettings(plan.desiredConfig);
  }

  override async modify(_pc: ParameterChange<GhosttyConfig>, plan: ModifyPlan<GhosttyConfig>): Promise<void> {
    // The whole block is written from the config, so one write covers every change
    await writeSettings(plan.desiredConfig);
  }

  override async destroy(_plan: DestroyPlan<GhosttyConfig>): Promise<void> {
    const file = ghosttyConfigPath();
    if (await FileUtils.fileExists(file)) {
      const contents = await fs.readFile(file, 'utf8');
      if (isOnlyBlock(contents)) {
        Utils.log(`Removing ${file}: it only held Codify's Ghostty settings`);
        await fs.rm(file);
      } else {
        Utils.log(`Removing Codify's Ghostty settings from ${file}. Your own lines are kept.`);
        await fs.writeFile(file, replaceBlock(contents, null));
      }
    }

    await (Utils.isMacOS() ? uninstallMacOS() : uninstallLinux());
  }
}

function ghosttyConfigPath(): string {
  return configPath(os.homedir(), (f) => fsSync.existsSync(f), { XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME }, Utils.isMacOS());
}

async function commandExists(command: string): Promise<boolean> {
  return (await getPty().spawnSafe(`command -v ${command}`, { interactive: true })).status === SpawnStatus.SUCCESS;
}

async function isInstalled(): Promise<boolean> {
  if ((await getPty().spawnSafe('which ghostty')).status === SpawnStatus.SUCCESS) {
    return true;
  }

  const paths = Utils.isMacOS() ? MACOS_APP_PATHS : [SNAP_BINARY];
  return paths.some((p) => fsSync.existsSync(p));
}

async function writeSettings(config: Partial<GhosttyConfig>): Promise<void> {
  const file = ghosttyConfigPath();
  const settings: GhosttySettings = {};
  for (const key of SETTINGS) {
    if (config[key] !== undefined) {
      (settings as Record<string, unknown>)[key] = config[key];
    }
  }

  await fs.mkdir(path.dirname(file), { recursive: true });
  const contents = (await FileUtils.fileExists(file)) ? await fs.readFile(file, 'utf8') : '';
  const updated = replaceBlock(contents, renderBlock(settings));
  if (updated !== contents) {
    Utils.log(`Writing Codify's Ghostty settings to ${file}`);
    await fs.writeFile(file, updated);
  }
}

/**
 * Ghostty only ships its own builds for macOS. On Linux, Codify uses the package its install page lists for the
 * distribution: Arch's extra repository, the scottames/ghostty COPR on Fedora, Ubuntu's own package (26.04 and newer),
 * and the snap everywhere else.
 */
async function installLinux(): Promise<void> {
  const $ = getPty();

  if (Utils.isArchBased()) {
    await Utils.installViaPkgMgr('ghostty');
    return;
  }

  if (Utils.isRedhatBased()) {
    const enable = `dnf copr enable -y ${FEDORA_COPR}`;
    if ((await $.spawnSafe(enable, { requiresRoot: true })).status !== SpawnStatus.SUCCESS) {
      // dnf copr comes with the dnf plugins package, which minimal installs leave out
      await Utils.installViaPkgMgr('dnf-plugins-core');
      await $.spawn(enable, { requiresRoot: true });
    }

    Utils.log(`Enabled the ${FEDORA_COPR} COPR repository, a community build of Ghostty for Fedora`);
    await Utils.installViaPkgMgr('ghostty');
    return;
  }

  if (Utils.isDebianBased()) {
    const { data } = await $.spawnSafe('apt-cache policy ghostty');
    if (hasAptCandidate(data)) {
      await Utils.installViaPkgMgr('ghostty');
      return;
    }
  }

  if (!(await commandExists('snap'))) {
    Utils.log('Installing snapd: Ghostty isn\'t in this distribution\'s repositories, so Codify installs its snap');
    await Utils.installViaPkgMgr('snapd');
  }

  await $.spawn('snap install ghostty --classic', { interactive: true, requiresRoot: true });
}

async function uninstallMacOS(): Promise<void> {
  // The cask's zap trashes ~/.config/ghostty and Application Support, where the user's own settings live
  const home = os.homedir();
  const keep = [
    path.join(process.env.XDG_CONFIG_HOME || path.join(home, '.config'), 'ghostty'),
    path.join(home, '.config', 'ghostty'),
    path.join(home, 'Library', 'Application Support', 'com.mitchellh.ghostty'),
  ];
  const uninstalled = await keepingPaths([...new Set(keep)], () =>
    Utils.uninstallViaPkgMgr('ghostty', { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW));
  const app = MACOS_APP_PATHS.find((p) => fsSync.existsSync(p));
  if (!uninstalled && app) {
    Utils.log(`Leaving ${app}: it wasn't installed with Homebrew. Drag it to the Trash to remove it.`);
  }
}

async function uninstallLinux(): Promise<void> {
  const $ = getPty();
  if ((await $.spawnSafe('snap list ghostty')).status === SpawnStatus.SUCCESS) {
    await $.spawn('snap remove ghostty', { requiresRoot: true });
    return;
  }

  await Utils.uninstallViaPkgMgr('ghostty');
  if (Utils.isRedhatBased()) {
    await $.spawnSafe(`dnf copr remove -y ${FEDORA_COPR}`, { requiresRoot: true });
  }
}
