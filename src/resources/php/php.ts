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
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { shellArg } from '../../utils/shell-escape.js';
import {
  addComposerBinToPath,
  installComposer,
  isComposerInstalled,
  removeComposerBinFromPath,
  uninstallComposer,
} from './composer.js';
import { GlobalPackagesParameter } from './global-packages-parameter.js';
import { ARCH_EXTENSIONS, ARCH_PHP_INI, PHP_PACKAGES, enableIniExtensions } from './php-utils.js';

export const schema = z.object({
  composer: z.boolean().optional()
    .describe('Install Composer, PHP\'s package manager, and put its global bin folder on PATH. Defaults to true.'),
  globalPackages: z.array(z.string()).optional()
    .describe('Command line tools to install with composer global require, e.g. ["laravel/installer", "phpstan/phpstan"]. A version constraint can follow a colon ("laravel/installer:^5.0").'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/php/README.md' })
  .describe('Installs PHP with the extensions Laravel, Symfony and WordPress expect, Composer, and global Composer tools like the Laravel installer.');

export type PhpConfig = z.infer<typeof schema>;

const defaultConfig: Partial<PhpConfig> = {
  composer: true,
  globalPackages: [],
}

const exampleLaravel: ExampleConfig = {
  title: 'PHP with the Laravel installer',
  description: 'Install PHP and Composer and the laravel command, ready for laravel new.',
  configs: [{
    type: 'php',
    composer: true,
    globalPackages: ['laravel/installer'],
  }]
}

const exampleTooling: ExampleConfig = {
  title: 'PHP with code quality tools',
  description: 'Install PHP and Composer with PHPStan and PHP CS Fixer available in every project, plus VS Code with PHP support.',
  configs: [
    {
      type: 'php',
      composer: true,
      globalPackages: ['phpstan/phpstan', 'friendsofphp/php-cs-fixer'],
    },
    {
      type: 'vscode',
      extensions: ['bmewburn.vscode-intelephense-client'],
    },
  ]
}

export class PhpResource extends Resource<PhpConfig> {
  getSettings(): ResourceSettings<PhpConfig> {
    return {
      id: 'php',
      // Composer unpacks downloads with unzip when PHP has no zip extension (Arch, dnf)
      requires: { macOS: ['homebrew'], linux: ['unzip'] },
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        composer: { type: 'boolean', default: true, canModify: true },
        globalPackages: { stateful: new GlobalPackagesParameter(), primary: true, destroyItems: true },
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['composer', 'laravel', 'symfony', 'wordpress', 'packagist', 'php-cli'],
        homepage: 'https://www.php.net',
        alternatives: ['mise-tool'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleLaravel,
          example2: exampleTooling,
        },
      },
    }
  }

  override async refresh(): Promise<Partial<PhpConfig> | null> {
    const { status } = await getPty().spawnSafe('which php');
    if (status !== SpawnStatus.SUCCESS) {
      return null;
    }

    return {
      composer: await isComposerInstalled(),
    };
  }

  override async create(plan: CreatePlan<PhpConfig>): Promise<void> {
    await Utils.installViaPkgMgr('php', packageOptions(), Utils.isMacOS() ? PackageManager.BREW : undefined);

    if (Utils.isArchBased()) {
      await this.enableArchExtensions();
    }

    if (plan.desiredConfig.composer !== false) {
      await installComposer();
      await addComposerBinToPath();
    }
  }

  override async modify(pc: ParameterChange<PhpConfig>, _plan: ModifyPlan<PhpConfig>): Promise<void> {
    if (pc.name !== 'composer') {
      return;
    }

    if (pc.newValue === false) {
      await removeComposerBinFromPath();
      await uninstallComposer();
    } else {
      await installComposer();
      await addComposerBinToPath();
    }
  }

  override async destroy(_plan: DestroyPlan<PhpConfig>): Promise<void> {
    if (await isComposerInstalled()) {
      await removeComposerBinFromPath();
      await uninstallComposer();
      Utils.log(`Keeping Composer's global folder (${composerHomeHint()}) with its cache and any global tools in it.`);
    }

    await Utils.uninstallViaPkgMgr('php', packageOptions(), Utils.isMacOS() ? PackageManager.BREW : undefined);
  }

  private async enableArchExtensions(): Promise<void> {
    const contents = await fs.readFile(ARCH_PHP_INI, 'utf8').catch(() => '');
    const updated = enableIniExtensions(contents, ARCH_EXTENSIONS);
    if (!contents || updated === contents) {
      return;
    }

    Utils.log(`Turning on the ${ARCH_EXTENSIONS.join(', ')} extensions in ${ARCH_PHP_INI}`);
    const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-php-'));
    try {
      const file = path.join(temporaryDir, 'php.ini');
      await fs.writeFile(file, updated, 'utf8');
      await getPty().spawn(`install -m 644 ${shellArg(file)} ${shellArg(ARCH_PHP_INI)}`, { requiresRoot: true });
    } finally {
      await fs.rm(temporaryDir, { recursive: true, force: true });
    }
  }
}

/** Each package manager installs its own list of packages (installViaPkgMgr's packageName) */
function packageOptions() {
  return Object.fromEntries(
    Object.entries(PHP_PACKAGES).map(([manager, packageName]) => [manager, { packageName }]),
  );
}

function composerHomeHint(): string {
  return Utils.isMacOS() ? '~/.composer' : '~/.config/composer or ~/.composer';
}
