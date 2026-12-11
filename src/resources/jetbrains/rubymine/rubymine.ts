import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  getPty,
  resolvePathWithVariables,
  untildify,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';

import {
  JetBrainsCommon,
  JetBrainsPluginsParameter,
  JetBrainsProductInfo,
} from '../common/jetbrains-common.js';
import { requiresOnMacOS } from '../../../utils/requires.js';
import { shellArg } from '../../../utils/shell-escape.js';

const PRODUCT: JetBrainsProductInfo = {
  macAppName: 'RubyMine',
  macBinaryName: 'rubymine',
  configDirPrefix: 'RubyMine',
  caskName: 'rubymine',
  snapName: 'rubymine',
  linuxCommand: 'rubymine',
  productCode: 'RM',
};

const schema = z
  .object({
    settingsZip: z
      .string()
      .optional()
      .describe('Absolute path to a settings ZIP exported from another RubyMine (File › Manage IDE Settings › Export Settings). Imported on the first install.'),
    importSettings: z
      .boolean()
      .optional()
      .describe('Import settingsZip when the IDE is first installed. Defaults to true. Set it to false to skip the import without removing the path.'),
    plugins: z
      .array(z.string())
      .optional()
      .describe('JetBrains Marketplace plugins to install, by ID (e.g. "com.github.copilot", "Docker"). The ID is on the plugin\'s Marketplace page under Additional Information.'),
    jvmMaxHeapSize: z
      .string()
      .optional()
      .describe('Maximum memory (JVM heap) for RubyMine, e.g. "4096m" for 4 GB. Defaults to the IDE\'s own setting, about 2 GB.'),
    jvmMinHeapSize: z
      .string()
      .optional()
      .describe('Memory (JVM heap) RubyMine starts with, e.g. "512m". Defaults to the IDE\'s own setting.'),
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/jetbrains/rubymine/README.md' })
  .describe('Installs JetBrains RubyMine, the IDE for Ruby and Rails, with the plugins and memory (JVM heap) settings you choose.');

export type RubyMineConfig = z.infer<typeof schema>;

const defaultConfig: Partial<RubyMineConfig> = {
  plugins: [],
};

const exampleBasic: ExampleConfig = {
  title: 'RubyMine with GitHub Copilot and Docker plugins',
  description:
    'Install RubyMine and add the GitHub Copilot and Docker integration plugins for a modern Ruby on Rails development workflow.',
  configs: [
    {
      type: 'rubymine',
      plugins: ['com.github.copilot', 'Docker'],
    },
  ],
};

const exampleAdvanced: ExampleConfig = {
  title: 'RubyMine with tuned JVM and imported settings',
  description:
    'Install RubyMine, import previous settings from a ZIP, and increase the heap to 4 GB for large projects.',
  configs: [
    {
      type: 'rubymine',
      settingsZip: '/path/to/rubymine-settings.zip',
      importSettings: true,
      jvmMaxHeapSize: '4096m',
      jvmMinHeapSize: '1024m',
      plugins: ['com.github.copilot', 'Docker'],
    },
  ],
};

export class RubyMineResource extends Resource<RubyMineConfig> {
  getSettings(): ResourceSettings<RubyMineConfig> {
    return {
      id: 'rubymine',
      requires: requiresOnMacOS('homebrew'),
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        settingsZip: { type: 'string', setting: true },
        importSettings: { type: 'boolean', setting: true },
        plugins: { stateful: new JetBrainsPluginsParameter<RubyMineConfig>(PRODUCT), order: 1 },
        jvmMaxHeapSize: { type: 'string', canModify: true },
        jvmMinHeapSize: { type: 'string', canModify: true },
      },
      registry: {
        category: ResourceCategory.EDITORS_IDES,
        keywords: ['jetbrains', 'ide', 'ruby', 'rails'],
        homepage: 'https://www.jetbrains.com/ruby/',
        defaultConfig,
        exampleConfigs: {
          example1: exampleBasic,
          example2: exampleAdvanced,
        },
      },
    };
  }

  override async refresh(parameters: Partial<RubyMineConfig>): Promise<Partial<RubyMineConfig> | null> {
    const installed = await JetBrainsCommon.isInstalled(PRODUCT);
    if (!installed) return null;

    const result: Partial<RubyMineConfig> = {};

    const configDir = await JetBrainsCommon.findConfigDir(PRODUCT);
    if (configDir) {
      const vmOptions = await JetBrainsCommon.readVmOptions(PRODUCT, configDir);
      if (parameters.jvmMaxHeapSize != null) result.jvmMaxHeapSize = vmOptions.maxHeap;
      if (parameters.jvmMinHeapSize != null) result.jvmMinHeapSize = vmOptions.minHeap;
    }

    return result;
  }

  override async create(plan: CreatePlan<RubyMineConfig>): Promise<void> {
    if (Utils.isMacOS()) {
      await JetBrainsCommon.installMacOS(PRODUCT);
    } else {
      await JetBrainsCommon.installLinux(PRODUCT);
    }

    const { settingsZip, importSettings = true, jvmMaxHeapSize, jvmMinHeapSize } = plan.desiredConfig;

    if (settingsZip && importSettings) {
      await this.importSettingsZip(settingsZip);
    }

    if (jvmMaxHeapSize != null || jvmMinHeapSize != null) {
      const configDir = await JetBrainsCommon.getOrCreateConfigDir(PRODUCT);
      if (configDir) {
        await JetBrainsCommon.writeVmOptions(PRODUCT, configDir, jvmMaxHeapSize, jvmMinHeapSize);
      }
    }
  }

  override async modify(pc: ParameterChange<RubyMineConfig>, plan: ModifyPlan<RubyMineConfig>): Promise<void> {
    if (pc.name !== 'jvmMaxHeapSize' && pc.name !== 'jvmMinHeapSize') return;

    const configDir = await JetBrainsCommon.getOrCreateConfigDir(PRODUCT);
    if (!configDir) return;

    const { jvmMaxHeapSize, jvmMinHeapSize } = plan.desiredConfig;

    if (jvmMaxHeapSize == null && jvmMinHeapSize == null) {
      await JetBrainsCommon.removeVmOptions(PRODUCT, configDir);
    } else {
      await JetBrainsCommon.writeVmOptions(PRODUCT, configDir, jvmMaxHeapSize, jvmMinHeapSize);
    }
  }

  override async destroy(plan: DestroyPlan<RubyMineConfig>): Promise<void> {
    const { jvmMaxHeapSize, jvmMinHeapSize } = plan.currentConfig;

    if (jvmMaxHeapSize != null || jvmMinHeapSize != null) {
      const configDir = await JetBrainsCommon.findConfigDir(PRODUCT);
      if (configDir) await JetBrainsCommon.removeVmOptions(PRODUCT, configDir);
    }

    if (Utils.isMacOS()) {
      await JetBrainsCommon.uninstallMacOS(PRODUCT);
    } else {
      await JetBrainsCommon.uninstallLinux(PRODUCT);
    }
  }

  private async importSettingsZip(settingsZip: string): Promise<void> {
    const $ = getPty();

    const unzipCheck = await $.spawnSafe('which unzip');
    if (unzipCheck.status !== SpawnStatus.SUCCESS) {
      await Utils.installViaPkgMgr('unzip');
    }

    const configDir = await JetBrainsCommon.getOrCreateConfigDir(PRODUCT);
    if (!configDir) {
      throw new Error('Cannot determine RubyMine config directory for settings import.');
    }

    await fs.mkdir(configDir, { recursive: true });
    await $.spawn(`unzip -o ${shellArg(resolvePathWithVariables(untildify(settingsZip)))} -d ${shellArg(configDir)}`, { interactive: true });
  }
}
