import { CreatePlan, DestroyPlan, ModifyPlan, ParameterChange, Resource, ResourceSettings, SpawnStatus, Utils, getPty, z, PackageManager } from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { exampleGithubCliBasic, exampleGithubCliFull } from './examples.js';
import { requiresOnMacOS } from '../../utils/requires.js';
import { downloadFile } from '../../utils/download.js';
import { shellArg, shellArgs } from '../../utils/shell-escape.js';
import { skipSshKeyFlag } from './gh-login.js';

// GitHub's own package repositories (https://github.com/cli/cli/blob/trunk/docs/install_linux.md). The gh in the
// distributions' repositories is years behind (Ubuntu 22.04 ships 2.4) and lacks flags Codify uses (--skip-ssh-key).
const APT_KEY_URL = 'https://cli.github.com/packages/githubcli-archive-keyring.gpg';
const APT_KEY_PATH = '/etc/apt/keyrings/githubcli-archive-keyring.gpg';
const APT_SOURCES_PATH = '/etc/apt/sources.list.d/github-cli.sources';
const APT_SOURCES = `Types: deb
URIs: https://cli.github.com/packages
Suites: stable
Components: main
Signed-By: ${APT_KEY_PATH}
`;
const RPM_REPO_URL = 'https://cli.github.com/packages/rpm/gh-cli.repo';
const RPM_REPO_PATH = '/etc/yum.repos.d/gh-cli.repo';

export const schema = z
  .object({
    gitProtocol: z
      .enum(['https', 'ssh'])
      .optional()
      .describe('Protocol gh uses for git operations: https or ssh. Defaults to https.'),
    editor: z
      .string()
      .optional()
      .describe('Editor gh opens for things like PR descriptions (e.g. nvim).'),
    prompt: z
      .enum(['enabled', 'disabled'])
      .optional()
      .describe('Turn gh\'s interactive prompts on or off. Turn them off for scripts. Defaults to enabled.'),
    pager: z
      .string()
      .optional()
      .describe('Pager for gh output (e.g. less).'),
    browser: z
      .string()
      .optional()
      .describe('Browser gh opens links in.'),
    interactiveLogin: z
      .boolean()
      .optional()
      .describe('Run gh auth login --web after installing, to sign in through the browser. A shortcut for adding a github-cli-auth resource.'),
  })
  .meta({ $comment: 'https://cli.github.com/manual/' })
  .describe('Installs the GitHub CLI (gh) and sets its global configuration: git protocol, editor, pager, browser and prompts.');

export type GithubCliConfig = z.infer<typeof schema>;

const CONFIG_KEY_MAP: Partial<Record<keyof GithubCliConfig, string>> = {
  gitProtocol: 'git_protocol',
  editor: 'editor',
  prompt: 'prompt',
  pager: 'pager',
  browser: 'browser',
};

const defaultConfig: Partial<GithubCliConfig> = {
  gitProtocol: 'https',
  prompt: 'enabled',
};

export class GithubCliResource extends Resource<GithubCliConfig> {
  getSettings(): ResourceSettings<GithubCliConfig> {
    return {
      id: 'github-cli',
      requires: requiresOnMacOS('homebrew'),
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        gitProtocol: { canModify: true },
        editor: { canModify: true },
        prompt: { canModify: true },
        pager: { canModify: true },
        browser: { canModify: true },
        interactiveLogin: { type: 'boolean', setting: true },
      },
      registry: {
        category: ResourceCategory.GIT_GITHUB,
        keywords: ['gh', 'github'],
        homepage: 'https://cli.github.com',
        defaultConfig,
        exampleConfigs: {
          example1: exampleGithubCliBasic,
          example2: exampleGithubCliFull,
        },
      },
    };
  }

  async refresh(_params: Partial<GithubCliConfig>): Promise<Partial<GithubCliConfig> | null> {
    const $ = getPty();

    const { status } = await $.spawnSafe('which gh');
    if (status === SpawnStatus.ERROR) return null;

    const { data, status: configStatus } = await $.spawnSafe('gh config list');
    if (configStatus === SpawnStatus.ERROR) return {};

    const configMap: Record<string, string> = {};
    for (const line of data.split('\n').filter(Boolean)) {
      const eqIdx = line.indexOf('=');
      if (eqIdx === -1) continue;
      const key = line.slice(0, eqIdx).trim();
      const value = line.slice(eqIdx + 1).trim();
      configMap[key] = value;
    }

    const result: Partial<GithubCliConfig> = {};

    if (configMap['git_protocol']) {
      result.gitProtocol = configMap['git_protocol'] as 'https' | 'ssh';
    }
    if (configMap['editor']) {
      result.editor = configMap['editor'];
    }
    if (configMap['prompt']) {
      result.prompt = configMap['prompt'] as 'enabled' | 'disabled';
    }
    if (configMap['pager']) {
      result.pager = configMap['pager'];
    }
    if (configMap['browser']) {
      result.browser = configMap['browser'];
    }

    return result;
  }

  async create(plan: CreatePlan<GithubCliConfig>): Promise<void> {
    const $ = getPty();
    if (Utils.isDebianBased()) {
      await downloadFile(APT_KEY_URL, APT_KEY_PATH, { requiresRoot: true });
      await writeRootFile(APT_SOURCES_PATH, APT_SOURCES);
    } else if (Utils.isRedhatBased()) {
      await downloadFile(RPM_REPO_URL, RPM_REPO_PATH, { requiresRoot: true });
    }

    await Utils.installViaPkgMgr('gh', { [PackageManager.PACMAN]: { packageName: 'github-cli' } });
    await this.applyConfig(plan.desiredConfig);
    if (plan.desiredConfig.interactiveLogin) {
      // Keys are managed by the ssh-key and github-cli-ssh-key resources: don't let gh generate or upload one.
      const protocolFlag = plan.desiredConfig.gitProtocol ? ` --git-protocol ${shellArg(plan.desiredConfig.gitProtocol)}` : '';
      await $.spawn(`gh auth login --web${await skipSshKeyFlag()}${protocolFlag}`, { interactive: true, stdin: true });
    }
  }

  async modify(pc: ParameterChange<GithubCliConfig>, _plan: ModifyPlan<GithubCliConfig>): Promise<void> {
    const $ = getPty();
    const ghKey = CONFIG_KEY_MAP[pc.name as keyof GithubCliConfig];
    if (ghKey !== undefined && pc.newValue !== undefined) {
      await $.spawn(`gh config set ${ghKey} ${shellArg(String(pc.newValue))}`, { interactive: true });
    }
  }

  async destroy(_plan: DestroyPlan<GithubCliConfig>): Promise<void> {
    await Utils.uninstallViaPkgMgr('gh');
    if (Utils.isLinux()) {
      await getPty().spawn(`rm -f ${shellArgs([APT_SOURCES_PATH, APT_KEY_PATH, RPM_REPO_PATH])}`, { requiresRoot: true });
    }
  }

  private async applyConfig(config: Partial<GithubCliConfig>): Promise<void> {
    const $ = getPty();
    for (const [key, ghKey] of Object.entries(CONFIG_KEY_MAP) as Array<[keyof GithubCliConfig, string]>) {
      const value = config[key];
      if (value !== undefined) {
        await $.spawn(`gh config set ${ghKey} ${shellArg(String(value))}`, { interactive: true });
      }
    }
  }
}

/** Writes a file owned by root (an apt sources file): written to a temporary file, then installed with mode 644 */
async function writeRootFile(target: string, contents: string): Promise<void> {
  const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-gh-'));
  try {
    const file = path.join(temporaryDir, path.basename(target));
    await fs.writeFile(file, contents, 'utf8');
    await getPty().spawn(`install -D -m 644 ${shellArgs([file, target])}`, { requiresRoot: true });
  } finally {
    await fs.rm(temporaryDir, { recursive: true, force: true });
  }
}
