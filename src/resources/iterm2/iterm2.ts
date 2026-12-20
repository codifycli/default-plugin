import {
  CreatePlan,
  ExampleConfig,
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
import { CODIFY_PROFILES_FILE, ITERM2_APP_PATHS, ITERM2_DOMAIN, profileGuid } from './iterm2-utils.js';
import { ProfilesParameter } from './profiles-parameter.js';

const DEFAULT_GUID_KEY = 'Default Bookmark Guid';

const profileSchema = z.object({
  name: z.string().min(1).describe('The profile\'s name, shown in Profiles and the new tab menu, e.g. "Codify".'),
  font: z
    .string()
    .regex(/^\S+$/)
    .optional()
    .describe('The font\'s PostScript name (Font Book shows it under the font\'s info), e.g. "JetBrainsMonoNF-Regular" for JetBrains Mono Nerd Font, "MesloLGSNF-Regular" for MesloLGS Nerd Font or "SFMono-Regular". Defaults to "Menlo-Regular" when only fontSize is set.'),
  fontSize: z.number().min(6).max(72).optional().describe('Font size in points, e.g. 14. Defaults to 13 when only font is set.'),
  workingDirectory: z.string().optional().describe('The folder new sessions start in, e.g. "~/projects". Leave it out to start in your home folder.'),
  command: z.string().optional().describe('A command to run instead of your login shell, e.g. "/opt/homebrew/bin/tmux new -A -s main".'),
  optionKeyAsMeta: z.boolean().optional().describe('Make both Option keys send Meta (iTerm2\'s "Esc+"), so Option+Left and Option+Right jump between words and Alt shortcuts work in the shell, tmux and Vim. When false, Option types special characters like å and ©.'),
  unlimitedScrollback: z.boolean().optional().describe('Keep every line of output in the scrollback instead of the last 1,000.'),
  columns: z.number().int().min(20).max(500).optional().describe('Width of new windows in characters, e.g. 120.'),
  rows: z.number().int().min(5).max(300).optional().describe('Height of new windows in lines, e.g. 35.'),
}).describe('An iTerm2 profile. Settings left out come from iTerm2\'s "Default" profile.');

export const schema = z
  .object({
    profiles: z
      .array(profileSchema)
      .optional()
      .describe('Profiles Codify writes to iTerm2\'s Dynamic Profiles folder (codify.json), with their font, size, starting folder and Option key behavior. Profiles you made in iTerm2\'s settings stay.'),
    defaultProfile: z
      .string()
      .optional()
      .describe('The name of one of the profiles above to use for new windows and tabs, e.g. "Codify".'),
  })
  .refine((config) => !config.defaultProfile || (config.profiles ?? []).some((p) => p.name === config.defaultProfile), {
    message: 'defaultProfile must be the name of one of the profiles.',
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/iterm2/README.md' })
  .describe('Installs iTerm2, the popular terminal app for macOS with split panes, search and a hotkey window, and sets up its profiles (font such as a Nerd Font, size, starting folder, Option key as Meta) and the default profile. macOS only.');

export type Iterm2Config = z.infer<typeof schema>;

const defaultConfig: Partial<Iterm2Config> = {
  profiles: [],
};

const exampleProfile: ExampleConfig = {
  title: 'iTerm2 with a coding profile',
  description: 'Install iTerm2 and make a bigger, easier to read profile the default, with Option+arrow word jumps and unlimited scrollback.',
  configs: [{
    type: 'iterm2',
    profiles: [{
      name: 'Codify',
      font: 'SFMono-Regular',
      fontSize: 14,
      optionKeyAsMeta: true,
      unlimitedScrollback: true,
      columns: 120,
      rows: 35,
    }],
    defaultProfile: 'Codify',
    os: ['macOS'],
  }],
};

const exampleNerdFont: ExampleConfig = {
  title: 'iTerm2 with a Nerd Font and Starship',
  description: 'Install JetBrains Mono Nerd Font, use it in a default iTerm2 profile that opens in your projects folder, and add the Starship prompt whose icons need it.',
  configs: [
    { type: 'nerd-fonts', fonts: ['JetBrainsMono'], os: ['macOS'] },
    {
      type: 'iterm2',
      profiles: [{ name: 'Dev', font: 'JetBrainsMonoNF-Regular', fontSize: 14, workingDirectory: '~/projects', optionKeyAsMeta: true }],
      defaultProfile: 'Dev',
      dependsOn: ['nerd-fonts'],
      os: ['macOS'],
    },
    { type: 'starship', os: ['macOS'] },
  ],
};

export class Iterm2Resource extends Resource<Iterm2Config> {
  getSettings(): ResourceSettings<Iterm2Config> {
    return {
      id: 'iterm2',
      operatingSystems: [OS.Darwin],
      requires: { macOS: ['homebrew'] },
      schema,
      parameterSettings: {
        profiles: { stateful: new ProfilesParameter(), order: 1, primary: true },
        defaultProfile: { canModify: true, primary: true },
      },
      registry: {
        category: ResourceCategory.SHELL_FILES,
        keywords: ['terminal', 'iterm', 'terminal-emulator', 'profile', 'font', 'split-panes', 'hotkey-window'],
        homepage: 'https://iterm2.com',
        defaultConfig,
        exampleConfigs: {
          example1: exampleProfile,
          example2: exampleNerdFont,
        },
      },
    };
  }

  async refresh(parameters: Partial<Iterm2Config>): Promise<Partial<Iterm2Config> | null> {
    if (!(await findApp())) {
      return null;
    }

    const result: Partial<Iterm2Config> = {};
    if (parameters.defaultProfile !== undefined) {
      const guid = await readDefaultGuid();
      result.defaultProfile = guid === profileGuid(parameters.defaultProfile) ? parameters.defaultProfile : guid;
    }

    return result;
  }

  async create(plan: CreatePlan<Iterm2Config>): Promise<void> {
    if (!(await findApp())) {
      await Utils.installViaPkgMgr('iterm2', { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW);
    }

    if (plan.desiredConfig.defaultProfile) {
      await setDefaultProfile(plan.desiredConfig.defaultProfile);
    }
  }

  async modify(pc: ParameterChange<Iterm2Config>): Promise<void> {
    if (pc.name === 'defaultProfile' && pc.newValue) {
      await setDefaultProfile(pc.newValue as string);
    }
  }

  async destroy(): Promise<void> {
    await fs.rm(CODIFY_PROFILES_FILE, { force: true });

    const uninstalled = await Utils.uninstallViaPkgMgr('iterm2', { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW);
    const app = await findApp();
    if (!uninstalled && app) {
      Utils.log(`Leaving ${app}: it wasn't installed with Homebrew. Drag it to the Trash to remove it.`);
    }
  }
}

async function findApp(): Promise<string | undefined> {
  for (const app of ITERM2_APP_PATHS) {
    // eslint-disable-next-line no-await-in-loop
    if (await fs.access(app).then(() => true, () => false)) {
      return app;
    }
  }

  return undefined;
}

async function readDefaultGuid(): Promise<string | undefined> {
  const { data, status } = await getPty().spawnSafe(`defaults read ${ITERM2_DOMAIN} ${shellArg(DEFAULT_GUID_KEY)}`);
  return status === SpawnStatus.SUCCESS ? data.trim().split(/\r?\n/).at(-1)?.trim() : undefined;
}

async function setDefaultProfile(name: string): Promise<void> {
  Utils.log(`Making "${name}" iTerm2's default profile (${DEFAULT_GUID_KEY} in ~/Library/Preferences/${ITERM2_DOMAIN}.plist). iTerm2 uses it from the next window it opens after a restart.`);
  await getPty().spawn(`defaults write ${ITERM2_DOMAIN} ${shellArg(DEFAULT_GUID_KEY)} -string ${shellArg(profileGuid(name))}`);
}
