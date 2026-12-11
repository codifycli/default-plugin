import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  FileUtils,
  getPty,
  PackageManager,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { PACMAN_CONF, addPacmanRepo, removePacmanRepo, updatePacmanConf } from '../../utils/pacman-repo.js';
import { requiresOnMacOS } from '../../utils/requires.js';
import { shellArgs } from '../../utils/shell-escape.js';
import { SublimePackagesParameter } from './packages-parameter.js';
import { SublimeSettingsParameter } from './settings-parameter.js';

const APPLICATION_PATH = '/Applications/Sublime Text.app';
const CASK = 'sublime-text';
const LINUX_PACKAGE = 'sublime-text';

const APT_KEY_URL = 'https://download.sublimetext.com/sublimehq-pub.gpg';
const APT_KEY_PATH = '/etc/apt/keyrings/sublimehq-pub.asc';
const APT_SOURCES_PATH = '/etc/apt/sources.list.d/sublime-text.sources';
const APT_SOURCES = `Types: deb
URIs: https://download.sublimetext.com/
Suites: apt/stable/
Signed-By: ${APT_KEY_PATH}
`;

const RPM_KEY_URL = 'https://download.sublimetext.com/sublimehq-rpm-pub.gpg';
const RPM_REPO_URL = (arch: string) => `https://download.sublimetext.com/rpm/stable/${arch}/sublime-text.repo`;
const RPM_REPO_PATH = '/etc/yum.repos.d/sublime-text.repo';

// https://www.sublimetext.com/docs/linux_repositories.html#pacman
const PACMAN_REPO = 'sublime-text';
const PACMAN_KEY_ID = '8A8F901A';
const PACMAN_SERVER = (arch: string) => `https://download.sublimetext.com/arch/stable/${arch}`;

const schema = z.object({
  packages: z
    .array(z.string())
    .optional()
    .describe('Packages from Package Control to install, by their name on packagecontrol.io (e.g. ["A File Icon", "LSP", "GitGutter"]). Package Control installs them the next time Sublime Text starts. Installed packages that aren\'t listed stay.'),
  settings: z
    .record(z.string(), z.unknown())
    .optional()
    .describe('Settings to merge into Preferences.sublime-settings (e.g. {"font_size": 14, "theme": "auto"}). Keys you don\'t list are kept.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/sublime-text/README.md' })
  .describe('Installs Sublime Text, the fast text and code editor, and manages its Package Control packages and Preferences.sublime-settings.');

export type SublimeTextConfig = z.infer<typeof schema>;

const defaultConfig: Partial<SublimeTextConfig> = {
  packages: [],
};

const exampleWebDev: ExampleConfig = {
  title: 'Sublime Text for web development',
  description: 'Install Sublime Text with language servers, git markers in the gutter, file icons and a few editor settings.',
  configs: [{
    type: 'sublime-text',
    packages: ['LSP', 'LSP-typescript', 'GitGutter', 'A File Icon'],
    settings: {
      font_size: 14,
      tab_size: 2,
      translate_tabs_to_spaces: true,
      ensure_newline_at_eof_on_save: true,
    },
  }],
};

const exampleWriting: ExampleConfig = {
  title: 'Sublime Text for Markdown writing',
  description: 'Set up Sublime Text for notes and docs with Markdown highlighting, a spell checker and word wrap.',
  configs: [{
    type: 'sublime-text',
    packages: ['MarkdownEditing', 'MarkdownPreview'],
    settings: {
      spell_check: true,
      word_wrap: true,
      wrap_width: 100,
      dictionary: 'Packages/Language - English/en_US.dic',
    },
  }],
};

export class SublimeTextResource extends Resource<SublimeTextConfig> {
  getSettings(): ResourceSettings<SublimeTextConfig> {
    return {
      id: 'sublime-text',
      operatingSystems: [OS.Darwin, OS.Linux],
      requires: requiresOnMacOS('homebrew'),
      schema,
      parameterSettings: {
        packages: { stateful: new SublimePackagesParameter(), order: 1, primary: true, destroyItems: true },
        settings: { stateful: new SublimeSettingsParameter(), order: 2 },
      },
      registry: {
        category: ResourceCategory.EDITORS_IDES,
        keywords: ['editor', 'sublime', 'subl', 'package-control', 'text-editor'],
        homepage: 'https://www.sublimetext.com',
        alternatives: ['vscode'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleWebDev,
          example2: exampleWriting,
        },
      },
    };
  }

  async refresh(): Promise<Partial<SublimeTextConfig> | null> {
    if (Utils.isMacOS()) {
      return (await FileUtils.dirExists(APPLICATION_PATH)) ? {} : null;
    }

    const $ = getPty();
    const { status } = await $.spawnSafe('which subl');
    return status === SpawnStatus.SUCCESS ? {} : null;
  }

  async create(_plan: CreatePlan<SublimeTextConfig>): Promise<void> {
    if (Utils.isMacOS()) {
      // The cask also links the `subl` command
      await Utils.installViaPkgMgr(CASK, { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW);
      return;
    }

    if (Utils.isDebianBased()) {
      await this.addAptRepository();
    } else if (Utils.isRedhatBased()) {
      await this.addRpmRepository();
    } else if (Utils.isArchBased()) {
      await this.addPacmanRepository();
    } else {
      throw new Error('Unsupported Linux distribution. Sublime Text can be installed on Debian based (Ubuntu, Debian, Mint), Red Hat based (Fedora, RHEL, CentOS) and Arch based (Arch, Manjaro, EndeavourOS) systems.');
    }

    // sync: the new repository's database hasn't been downloaded yet
    await Utils.installViaPkgMgr(LINUX_PACKAGE, { [PackageManager.PACMAN]: { sync: true } });
  }

  async destroy(_plan: DestroyPlan<SublimeTextConfig>): Promise<void> {
    if (Utils.isMacOS()) {
      const removed = await Utils.uninstallViaPkgMgr(CASK, { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW);
      // Installed by dragging the app from the .dmg
      if (!removed) {
        await fs.rm(APPLICATION_PATH, { force: true, recursive: true });
      }

      return;
    }

    const $ = getPty();
    await Utils.uninstallViaPkgMgr(LINUX_PACKAGE);
    await $.spawn(`rm -f ${shellArgs([APT_SOURCES_PATH, APT_KEY_PATH, RPM_REPO_PATH])}`, { requiresRoot: true });

    if (Utils.isArchBased()) {
      Utils.log(`Removing the [${PACMAN_REPO}] repository from ${PACMAN_CONF}.`);
      await updatePacmanConf((conf) => removePacmanRepo(conf, PACMAN_REPO));
      await $.spawnSafe(`pacman-key --delete ${PACMAN_KEY_ID}`, { requiresRoot: true });
    }
  }

  private async addPacmanRepository(): Promise<void> {
    const $ = getPty();
    const arch = (await Utils.isArmArch()) ? 'aarch64' : 'x86_64';

    // Trust Sublime HQ's signing key, then add its repository to pacman.conf
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-sublime-'));
    const keyFile = path.join(tmpDir, 'sublimehq-pub.gpg');
    try {
      await FileUtils.downloadFile(APT_KEY_URL, keyFile);
      await $.spawn(`pacman-key --add ${shellArgs([keyFile])}`, { requiresRoot: true });
      await $.spawn(`pacman-key --lsign-key ${PACMAN_KEY_ID}`, { requiresRoot: true });
    } finally {
      await fs.rm(tmpDir, { force: true, recursive: true });
    }

    Utils.log(`Adding the [${PACMAN_REPO}] repository to ${PACMAN_CONF}.`);
    await updatePacmanConf((conf) => addPacmanRepo(conf, PACMAN_REPO, PACMAN_SERVER(arch)));
  }

  private async addAptRepository(): Promise<void> {
    await this.writeRootFile(APT_KEY_PATH, async (tmp) => FileUtils.downloadFile(APT_KEY_URL, tmp));
    await this.writeRootFile(APT_SOURCES_PATH, async (tmp) => fs.writeFile(tmp, APT_SOURCES, 'utf8'));
  }

  private async addRpmRepository(): Promise<void> {
    const $ = getPty();
    const arch = (await Utils.isArmArch()) ? 'aarch64' : 'x86_64';

    await $.spawn(`rpm -v --import ${RPM_KEY_URL}`, { requiresRoot: true });
    await this.writeRootFile(RPM_REPO_PATH, async (tmp) => FileUtils.downloadFile(RPM_REPO_URL(arch), tmp));
  }

  /** Writes a file owned by root: `write` fills a temporary file, which is then installed with mode 644 */
  private async writeRootFile(target: string, write: (tmp: string) => Promise<void>): Promise<void> {
    const $ = getPty();
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-sublime-'));
    const tmp = path.join(tmpDir, path.basename(target));

    try {
      await write(tmp);
      await $.spawn(`install -D -m 644 ${shellArgs([tmp, target])}`, { requiresRoot: true });
    } finally {
      await fs.rm(tmpDir, { force: true, recursive: true });
    }
  }
}
