import {
  ExampleConfig,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { PoetryConfigParameter, PoetryPluginsParameter, poetryFromPipx } from './parameters.js';
import { CONFIG_KEY_REGEX, PLUGIN_REGEX, SECRET_KEY_PREFIXES } from './poetry-utils.js';

export const schema = z.object({
  config: z.record(
    z.string(),
    z.union([z.boolean(), z.number(), z.string()]).describe('The setting\'s value: true / false, a number or text.'),
  )
    .superRefine((value, ctx) => {
      for (const key of Object.keys(value)) {
        if (!CONFIG_KEY_REGEX.test(key)) {
          ctx.addIssue({ code: 'custom', message: `"${key}" isn't a Poetry setting: use a name from poetry config --list, e.g. virtualenvs.in-project` });
        } else if (SECRET_KEY_PREFIXES.some((prefix) => key.startsWith(prefix))) {
          ctx.addIssue({ code: 'custom', message: `"${key}" holds a password or token: set it with poetry config ${key} yourself, so it goes in your keyring and not in a config file` });
        }
      }
    })
    .optional()
    .describe('Poetry\'s global settings, set with poetry config, e.g. { "virtualenvs.in-project": true, "installer.max-workers": 4 }. Names are the ones poetry config --list shows. Settings you don\'t list are left alone. Passwords and tokens (http-basic.*, pypi-token.*) aren\'t allowed here.'),
  plugins: z.array(z.string().regex(PLUGIN_REGEX).describe('A plugin from PyPI, with an optional version spec, e.g. "poetry-plugin-export".'))
    .optional()
    .describe('Poetry plugins to install into Poetry\'s own environment, e.g. ["poetry-plugin-shell", "poetry-plugin-export"]. Poetry 2 moved poetry shell and poetry export into these two. Plugins you added yourself stay.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/python/poetry/README.md' })
  .describe('Installs Poetry, the Python dependency manager and packaging tool (pyproject.toml, poetry.lock, poetry install / add / run), with pipx, and sets its global settings like virtualenvs.in-project and its plugins (poetry shell, poetry export).');

export type PoetryConfig = z.infer<typeof schema>;

const defaultConfig: Partial<PoetryConfig> = {
  config: { 'virtualenvs.in-project': true },
  plugins: [],
};

const exampleInProject: ExampleConfig = {
  title: 'Poetry with project virtualenvs',
  description: 'Install Poetry, keep each project\'s virtualenv in a .venv folder next to its pyproject.toml (where editors find it), and bring back poetry shell and poetry export.',
  configs: [{
    type: 'poetry',
    config: {
      'virtualenvs.in-project': true,
    },
    plugins: ['poetry-plugin-shell', 'poetry-plugin-export'],
  }],
};

const exampleWithPython: ExampleConfig = {
  title: 'Python with pyenv and Poetry',
  description: 'Install the newest Python with pyenv, then Poetry on top of pipx, with project virtualenvs and four parallel installers.',
  configs: [
    { type: 'pyenv', pythonVersions: ['3.13'], global: '3.13' },
    { type: 'pipx' },
    {
      type: 'poetry',
      config: {
        'virtualenvs.in-project': true,
        'installer.max-workers': 4,
      },
      dependsOn: ['pyenv'],
    },
  ],
};

export class PoetryResource extends Resource<PoetryConfig> {
  getSettings(): ResourceSettings<PoetryConfig> {
    return {
      id: 'poetry',
      operatingSystems: [OS.Darwin, OS.Linux],
      requires: ['pipx'],
      schema,
      parameterSettings: {
        config: { stateful: new PoetryConfigParameter(), order: 1, primary: true },
        plugins: { stateful: new PoetryPluginsParameter(), order: 2, primary: true },
      },
      destroy: {
        removeStatefulParametersFirst: true,
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['python', 'pyproject', 'dependency-manager', 'package-manager', 'virtualenv', 'lockfile', 'pypi', 'packaging'],
        homepage: 'https://python-poetry.org',
        alternatives: ['uv'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleInProject,
          example2: exampleWithPython,
        },
      },
    };
  }

  override async refresh(): Promise<Partial<PoetryConfig> | null> {
    const { status } = await getPty().spawnSafe('poetry --version --no-ansi');
    return status === SpawnStatus.SUCCESS ? {} : null;
  }

  override async create(): Promise<void> {
    const $ = getPty();
    if ((await $.spawnSafe('poetry --version --no-ansi', { interactive: true })).status === SpawnStatus.SUCCESS) {
      Utils.log('Skipping installing Poetry because it was already installed another way. Codify sets its settings and plugins.');
      return;
    }

    await $.spawn('pipx install poetry', { interactive: true });
  }

  override async destroy(): Promise<void> {
    const $ = getPty();
    if (await poetryFromPipx()) {
      await $.spawn('pipx uninstall poetry', { interactive: true });
      return;
    }

    const { data } = await $.spawnSafe('command -v poetry', { interactive: true });
    Utils.log(`Leaving ${data.trim().split('\n').at(-1)?.trim() || 'Poetry'}: it wasn't installed with pipx (Poetry's own installer or Homebrew, for example). Remove it the way you installed it.`);
  }
}
