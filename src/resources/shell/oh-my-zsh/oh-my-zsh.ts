import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  FileUtils,
  getPty,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import path from 'node:path';

import { requiresOnMacOS } from '../../../utils/requires.js';
import { shellArg } from '../../../utils/shell-escape.js';
import { CustomReposParameter } from './custom-repos-parameter.js';
import { OhMyZshPluginsParameter } from './plugins-parameter.js';
import {
  addBlock,
  DEFAULT_THEME,
  ohMyZshBlock,
  removeOhMyZsh,
  setTheme,
  setUpdateMode,
  syncP10kWizardGuard,
  UPDATE_MODES,
  zshrcPath,
} from './zshrc.js';
import { editZshrc, readOhMyZsh } from './zshrc-file.js';

const REPOSITORY = 'https://github.com/ohmyzsh/ohmyzsh.git';

// Names end up in .zshrc and in folder names: no spaces, quotes or shell characters
const NAME_REGEX = /^[\w.@+-]+$/;
const THEME_REGEX = /^[\w.@+-]+(?:\/[\w.@+-]+)?$/;

const customRepo = (kind: string) => z.object({
  name: z.string().regex(NAME_REGEX).describe(`Folder name in $ZSH_CUSTOM/${kind}. Letters, numbers, ".", "_", "-", "@" and "+".`),
  url: z.string().regex(/^\S+$/).describe('Git URL to clone (https or SSH).'),
});

const schema = z.object({
  theme: z
    .string()
    .regex(THEME_REGEX)
    .optional()
    .describe('Prompt theme (ZSH_THEME), e.g. "robbyrussell" or "agnoster". A theme from customThemes is written as "<folder>/<theme>", e.g. "powerlevel10k/powerlevel10k". Defaults to "robbyrussell" when Oh My Zsh is installed.'),
  plugins: z
    .array(z.string().regex(NAME_REGEX))
    .optional()
    .describe('Plugins that ship with Oh My Zsh to turn on (e.g. ["git", "docker", "z"]). Plugins from customPlugins are turned on automatically and don\'t need to be listed.'),
  customPlugins: z
    .array(customRepo('plugins'))
    .optional()
    .describe('Plugins that don\'t ship with Oh My Zsh, cloned from git into $ZSH_CUSTOM/plugins/<name> and turned on after the built-in plugins (e.g. zsh-autosuggestions, zsh-syntax-highlighting).'),
  customThemes: z
    .array(customRepo('themes'))
    .optional()
    .describe('Themes that don\'t ship with Oh My Zsh, cloned from git into $ZSH_CUSTOM/themes/<name> (e.g. powerlevel10k). Select one with theme.'),
  updateMode: z
    .enum(UPDATE_MODES)
    .optional()
    .describe('How Oh My Zsh updates itself: "auto" updates without asking, "reminder" asks every few weeks (Oh My Zsh\'s default), "disabled" never checks.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/shell/oh-my-zsh/README.md' })
  .describe('Installs Oh My Zsh, the framework for zsh configuration, and sets its theme, plugins and update mode in ~/.zshrc.');

export type OhMyZshConfig = z.infer<typeof schema>;

const defaultConfig: Partial<OhMyZshConfig> = {
  theme: DEFAULT_THEME,
  plugins: ['git'],
};

const exampleBasic: ExampleConfig = {
  title: 'Oh My Zsh with everyday plugins',
  description: 'Install Oh My Zsh with the agnoster theme and the git, docker and z plugins for shortcuts and completions.',
  configs: [{
    type: 'oh-my-zsh',
    theme: 'agnoster',
    plugins: ['git', 'docker', 'z'],
  }],
};

const examplePowerlevel10k: ExampleConfig = {
  title: 'Oh My Zsh with powerlevel10k, autosuggestions and syntax highlighting',
  description: 'The popular setup: the powerlevel10k prompt, suggestions from your history as you type and colored commands.',
  configs: [{
    type: 'oh-my-zsh',
    theme: 'powerlevel10k/powerlevel10k',
    plugins: ['git'],
    customPlugins: [
      { name: 'zsh-autosuggestions', url: 'https://github.com/zsh-users/zsh-autosuggestions' },
      { name: 'zsh-syntax-highlighting', url: 'https://github.com/zsh-users/zsh-syntax-highlighting' },
    ],
    customThemes: [
      { name: 'powerlevel10k', url: 'https://github.com/romkatv/powerlevel10k' },
    ],
  }],
};

export class OhMyZshResource extends Resource<OhMyZshConfig> {
  getSettings(): ResourceSettings<OhMyZshConfig> {
    return {
      id: 'oh-my-zsh',
      operatingSystems: [OS.Darwin, OS.Linux],
      requires: requiresOnMacOS('xcode-tools'),
      schema,
      parameterSettings: {
        theme: { canModify: true, primary: true },
        updateMode: { canModify: true },
        plugins: { stateful: new OhMyZshPluginsParameter(), order: 1, primary: true, destroyItems: true },
        customPlugins: { stateful: new CustomReposParameter('plugins'), order: 2 },
        customThemes: { stateful: new CustomReposParameter('themes'), order: 3 },
      },
      registry: {
        category: ResourceCategory.SHELL_FILES,
        keywords: ['zsh', 'shell', 'prompt', 'theme', 'plugins', 'powerlevel10k', 'zshrc', 'ohmyzsh'],
        homepage: 'https://ohmyz.sh',
        defaultConfig,
        exampleConfigs: {
          example1: exampleBasic,
          example2: examplePowerlevel10k,
        },
      },
    };
  }

  async refresh(): Promise<Partial<OhMyZshConfig> | null> {
    const { lines, zsh } = await readOhMyZsh();
    if (!(await FileUtils.fileExists(path.join(zsh, 'oh-my-zsh.sh')))) {
      return null;
    }

    return {
      theme: lines.theme,
      updateMode: lines.updateMode,
    };
  }

  async create(plan: CreatePlan<OhMyZshConfig>): Promise<void> {
    const { theme, updateMode } = plan.desiredConfig;
    const { lines, zsh } = await readOhMyZsh();

    if (Utils.isLinux()) {
      await this.installIfMissing('zsh');
      await this.installIfMissing('git');
    }

    if (await FileUtils.dirExists(zsh)) {
      throw new Error(`${zsh} already exists but has no oh-my-zsh.sh. Move or delete it and apply again.`);
    }

    const $ = getPty();
    await $.spawn(`git clone --depth=1 ${REPOSITORY} ${shellArg(zsh)}`);

    // An existing setup (dotfiles copied from another machine) keeps its place in .zshrc
    await editZshrc((content) => {
      if (!lines.sourced) {
        return syncP10kWizardGuard(addBlock(content, ohMyZshBlock({ theme, updateMode, zsh: lines.zsh })));
      }

      let updated = content;
      if (theme) updated = setTheme(updated, theme);
      if (updateMode) updated = setUpdateMode(updated, updateMode);
      return syncP10kWizardGuard(updated);
    });

    Utils.log(`Set up Oh My Zsh in ${zshrcPath()}. Open a new terminal to use it.`);
  }

  async modify(pc: ParameterChange<OhMyZshConfig>, _plan: ModifyPlan<OhMyZshConfig>): Promise<void> {
    if (pc.name === 'theme') {
      await editZshrc((content) => syncP10kWizardGuard(setTheme(content, pc.newValue ?? DEFAULT_THEME)));
    }

    if (pc.name === 'updateMode' && pc.newValue) {
      await editZshrc((content) => setUpdateMode(content, pc.newValue));
    }
  }

  async destroy(_plan: DestroyPlan<OhMyZshConfig>): Promise<void> {
    const { zsh } = await readOhMyZsh();

    await editZshrc(removeOhMyZsh);
    await fs.rm(zsh, { force: true, recursive: true });

    Utils.log(`Removed Oh My Zsh from ${zshrcPath()} and deleted ${zsh}.`);
  }

  private async installIfMissing(binary: string): Promise<void> {
    const $ = getPty();
    const { status } = await $.spawnSafe(`which ${binary}`);
    if (status !== SpawnStatus.SUCCESS) {
      await Utils.installViaPkgMgr(binary);
    }
  }
}
