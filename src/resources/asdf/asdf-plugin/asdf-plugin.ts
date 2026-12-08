import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  Resource,
  ResourceSettings,
  SpawnStatus,
  getPty,
  z
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { AsdfPluginVersionsParameter } from './version-parameter.js';
import { requiresOnMacOS } from '../../../utils/requires.js';
import { shellArg } from '../../../utils/shell-escape.js';

const schema = z
  .object({
    plugin: z.string().describe('Name of the plugin (e.g. nodejs, python, golang).'),
    versions: z
      .array(z.string())
      .describe('Versions to install (e.g. ["latest", "20.15.0"]). Use "latest" to track the newest release: each apply installs it when a newer one is out, and older installs are kept. Other keywords are passed to the plugin as they are.')
      .optional(),
    gitUrl: z
      .string()
      .describe('Git URL to add the plugin from, for plugins that aren\'t in the asdf plugin index.')
      .optional()
  })
    .describe('Adds an asdf plugin (e.g. nodejs, python, ruby) and installs versions of that tool with asdf.');
export type AsdfPluginConfig = z.infer<typeof schema>;

const defaultConfig: Partial<AsdfPluginConfig> = {
  plugin: '<Replace me here!>',
}

const exampleNodejs: ExampleConfig = {
  title: 'Node.js plugin via asdf',
  description: 'Install the asdf Node.js plugin and pin specific versions for your environment.',
  configs: [{
    type: 'asdf-plugin',
    plugin: 'nodejs',
    versions: ['22.0.0', 'lts'],
  }]
}

const exampleFullInstall: ExampleConfig = {
  title: 'Full asdf setup: install, plugin and version',
  description: 'Install asdf, add the Node.js plugin and install a specific Node.js version, starting from nothing.',
  configs: [
    {
      type: 'asdf',
      plugins: ['nodejs'],
    },
    {
      type: 'asdf-plugin',
      plugin: 'nodejs',
    },
    {
      type: 'asdf-install',
      plugin: 'nodejs',
      versions: ['22.0.0'],
    },
  ]
}

const PLUGIN_LIST_REGEX = /^([^ ]+?)\s+([^ ]+)/

export class AsdfPluginResource extends Resource<AsdfPluginConfig> {
  getSettings(): ResourceSettings<AsdfPluginConfig> {
    return {
      id: 'asdf-plugin',
      requires: requiresOnMacOS('xcode-tools'),
      operatingSystems: [OS.Darwin, OS.Linux],
      dependencies: ['asdf'],
      schema,
      parameterSettings: {
        versions: { stateful: new AsdfPluginVersionsParameter(), primary: true, destroyItems: true }
      },
      allowMultiple: {
        identifyingParameters: ['plugin'],
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['version-manager', 'node', 'python', 'ruby', 'go'],
        homepage: 'https://asdf-vm.com',
        defaultConfig,
        exampleConfigs: {
          example1: exampleNodejs,
          example2: exampleFullInstall,
        },
      },
    }
  }

  async refresh(parameters: Partial<AsdfPluginConfig>): Promise<Partial<AsdfPluginConfig> | Partial<AsdfPluginConfig>[] | null> {
    const $ = getPty();
    if ((await $.spawnSafe('which asdf')).status === SpawnStatus.ERROR) {
      return null;
    }

    const installedVersions = (await $.spawn('asdf plugin list --urls'))
      .data
      .split(/\n/)
      .filter(Boolean)
      .map((l) => {
        const matches = l.match(PLUGIN_LIST_REGEX)

        if (!matches) {
          return null;
        }

        const [original, name, gitUrl] = matches;
        return [name, gitUrl] as const;
      }).filter(Boolean)
      .map((l) => l!);


    const installedPlugin = installedVersions.find(([name]) => name === parameters.plugin);
    if (!installedPlugin) {
      return null;
    }

    return {
      plugin: parameters.plugin,
      gitUrl: installedPlugin[1],
    };
  }

  async create(plan: CreatePlan<AsdfPluginConfig>): Promise<void> {
    const $ = getPty();
    await $.spawn(`asdf plugin add ${shellArg(plan.desiredConfig.plugin)} ${plan.desiredConfig.gitUrl ? shellArg(plan.desiredConfig.gitUrl) : ''}`, { interactive: true });
  }

  async destroy(plan: DestroyPlan<AsdfPluginConfig>): Promise<void> {
    const $ = getPty();
    await $.spawn(`asdf plugin remove ${shellArg(plan.currentConfig.plugin)} ${plan.currentConfig.gitUrl ? shellArg(plan.currentConfig.gitUrl) : ''}`, { interactive: true });
  }
}

