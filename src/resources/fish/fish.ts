import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  ParameterChange,
  RefreshContext,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { FileUtils } from '../../utils/file-utils.js';
import { SAFE_UNQUOTED_PATH_REGEX, shellArg } from '../../utils/shell-escape.js';
import { FishAbbreviationsParameter } from './abbreviations-parameter.js';
import {
  ABBREVIATION_NAME_REGEX,
  ABBREVIATION_VALUE_REGEX,
  PLUGIN_REGEX,
  fallbackShell,
  fishConfigDir,
  isFishPath,
  parseEtcShells,
  parseLoginShell,
  removeFromEtcShells,
} from './fish-utils.js';
import { FishPluginsParameter } from './plugins-parameter.js';

const ETC_SHELLS = '/etc/shells';

export const schema = z.object({
  defaultShell: z.boolean()
    .optional()
    .describe('Make fish your login shell, the one every new terminal opens. Codify adds fish to /etc/shells and changes your account\'s shell (chsh). Setting it to false switches back to zsh on macOS or bash on Linux. Left out, your login shell isn\'t touched.'),
  plugins: z.array(z.string().regex(PLUGIN_REGEX).describe('A plugin as fisher takes it: a GitHub owner/repo with an optional @tag or @branch, e.g. "jorgebucaran/nvm.fish" or "ilancosman/tide@v6".'))
    .optional()
    .describe('fish plugins to install with fisher, the fish plugin manager, which is installed for you. e.g. ["PatrickF1/fzf.fish", "jorgebucaran/autopair.fish"]'),
  abbreviations: z.record(
    z.string().regex(ABBREVIATION_NAME_REGEX).describe('The abbreviation you type, e.g. "gco".'),
    z.string().regex(ABBREVIATION_VALUE_REGEX).describe('What it expands to when you press space or enter, e.g. "git checkout".'),
  )
    .optional()
    .describe('fish abbreviations: short words that expand into the full command as you type, so your history shows the real command. e.g. { "gco": "git checkout", "k": "kubectl" }'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/fish/README.md' })
  .describe('Installs fish, the friendly interactive shell with autosuggestions and syntax highlighting out of the box, can make it your login shell, and installs fisher plugins and abbreviations.');

export type FishConfig = z.infer<typeof schema>;

const defaultConfig: Partial<FishConfig> = {
  defaultShell: true,
  plugins: [],
  abbreviations: {},
};

const exampleDefault: ExampleConfig = {
  title: 'fish as your login shell, with abbreviations',
  description: 'Install fish, make it the shell every new terminal opens, and add abbreviations that expand to the full Git commands as you type.',
  configs: [{
    type: 'fish',
    defaultShell: true,
    abbreviations: {
      gs: 'git status',
      gco: 'git checkout',
      gp: 'git push',
    },
  }],
};

const examplePlugins: ExampleConfig = {
  title: 'fish with fzf search and auto pairs',
  description: 'Install fzf and fish with the fzf.fish plugin for fuzzy search of history and files, and autopair.fish to close brackets and quotes.',
  configs: [
    { type: 'fzf' },
    {
      type: 'fish',
      defaultShell: true,
      plugins: ['PatrickF1/fzf.fish', 'jorgebucaran/autopair.fish'],
    },
  ],
};

export class FishResource extends Resource<FishConfig> {
  getSettings(): ResourceSettings<FishConfig> {
    return {
      id: 'fish',
      operatingSystems: [OS.Darwin, OS.Linux],
      requires: { macOS: ['homebrew'] },
      schema,
      parameterSettings: {
        defaultShell: { type: 'boolean', canModify: true, primary: true },
        plugins: { stateful: new FishPluginsParameter(), order: 1, primary: true },
        abbreviations: { stateful: new FishAbbreviationsParameter(), order: 2 },
      },
      // fisher and the abbreviations file need fish, so they go before the package
      destroy: { removeStatefulParametersFirst: true },
      registry: {
        category: ResourceCategory.SHELL_FILES,
        keywords: ['shell', 'fisher', 'terminal', 'autosuggestions', 'abbr', 'chsh', 'login-shell', 'zsh', 'bash'],
        homepage: 'https://fishshell.com',
        alternatives: ['oh-my-zsh'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleDefault,
          example2: examplePlugins,
        },
      },
    };
  }

  override async refresh(parameters: Partial<FishConfig>, context: RefreshContext<FishConfig>): Promise<Partial<FishConfig> | null> {
    const { status } = await getPty().spawnSafe('command -v fish');
    if (status !== SpawnStatus.SUCCESS) {
      return null;
    }

    // Only compared when the config says something about it, so declaring fish never changes the login shell by itself
    if (parameters.defaultShell === undefined && context.commandType !== 'import') {
      return {};
    }

    return { defaultShell: isFishPath(await loginShell()) };
  }

  override async create(plan: CreatePlan<FishConfig>): Promise<void> {
    await Utils.installViaPkgMgr('fish');

    if (plan.desiredConfig.defaultShell) {
      await this.makeDefault();
    }
  }

  override async modify(pc: ParameterChange<FishConfig>, _plan: ModifyPlan<FishConfig>): Promise<void> {
    if (pc.name !== 'defaultShell') {
      return;
    }

    await (pc.newValue ? this.makeDefault() : this.restoreShell());
  }

  override async destroy(_plan: DestroyPlan<FishConfig>): Promise<void> {
    const fishPath = await findFish();

    if (isFishPath(await loginShell())) {
      await this.restoreShell();
    }

    if (fishPath && (await readEtcShells()).includes(fishPath)) {
      await writeEtcShells(removeFromEtcShells(await fs.readFile(ETC_SHELLS, 'utf8'), fishPath));
      Utils.log(`Removed ${fishPath} from ${ETC_SHELLS}.`);
    }

    await Utils.uninstallViaPkgMgr('fish');

    if (await FileUtils.dirExists(fishConfigDir())) {
      Utils.log(`Keeping your fish settings and history in ${fishConfigDir()}, in case you install fish again.`);
    }
  }

  /** chsh refuses shells that aren't in /etc/shells, and Homebrew doesn't add its fish there. */
  private async makeDefault(): Promise<void> {
    const fishPath = await findFish();
    if (!fishPath) {
      throw new Error('fish was installed but isn\'t on PATH. Open a new terminal and run Codify again.');
    }

    if (!SAFE_UNQUOTED_PATH_REGEX.test(fishPath)) {
      throw new Error(`Unexpected path for fish: ${fishPath}`);
    }

    if (!(await readEtcShells()).includes(fishPath)) {
      await getPty().spawn(`sh -c ${shellArg(`echo ${fishPath} >> ${ETC_SHELLS}`)}`, { requiresRoot: true });
      Utils.log(`Added ${fishPath} to ${ETC_SHELLS} so it can be a login shell.`);
    }

    await setLoginShell(fishPath);
    Utils.log(`Changed your login shell to ${fishPath}. New terminals open fish (log out and back in where a terminal keeps the old one).`);
  }

  private async restoreShell(): Promise<void> {
    const shell = fallbackShell(process.env.SHELL, await readEtcShells(), Utils.isMacOS());
    await setLoginShell(shell);
    Utils.log(`Changed your login shell back to ${shell}.`);
  }
}

async function findFish(): Promise<string | undefined> {
  const { status, data } = await getPty().spawnSafe('command -v fish', { interactive: true });
  if (status !== SpawnStatus.SUCCESS) {
    return undefined;
  }

  return data.trim().split('\n').map((line) => line.trim()).findLast((line) => line.startsWith('/'));
}

async function loginShell(): Promise<string | undefined> {
  const user = os.userInfo().username;
  const macOS = Utils.isMacOS();
  const command = macOS ? `dscl . -read ${shellArg(`/Users/${user}`)} UserShell` : `getent passwd ${shellArg(user)}`;
  const { status, data } = await getPty().spawnSafe(command);
  return status === SpawnStatus.SUCCESS ? parseLoginShell(data, macOS) : undefined;
}

/** As root, so it doesn't ask for the password the way chsh does. */
async function setLoginShell(shell: string): Promise<void> {
  const user = os.userInfo().username;
  const command = Utils.isMacOS()
    ? `dscl . -create ${shellArg(`/Users/${user}`)} UserShell ${shellArg(shell)}`
    : `usermod -s ${shellArg(shell)} ${shellArg(user)}`;
  await getPty().spawn(command, { requiresRoot: true });
}

async function readEtcShells(): Promise<string[]> {
  try {
    return parseEtcShells(await fs.readFile(ETC_SHELLS, 'utf8'));
  } catch {
    return [];
  }
}

async function writeEtcShells(contents: string): Promise<void> {
  const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-shells-'));
  try {
    const file = path.join(temporaryDir, 'shells');
    await fs.writeFile(file, contents, 'utf8');
    await getPty().spawn(`cp ${shellArg(file)} ${ETC_SHELLS}`, { requiresRoot: true });
  } finally {
    await fs.rm(temporaryDir, { recursive: true, force: true });
  }
}
