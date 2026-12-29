import {
  ExampleConfig,
  getPty,
  InstalledRuntime,
  isNumericVersion,
  ResourceSettings,
  RuntimeProvider,
  RuntimeReleases,
  RuntimeResource,
  SpawnStatus,
  Utils,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { lastLine, pythonReleases } from '../../../utils/runtime-releases.js';

export const schema = z.object({
  version: z
    .string()
    .refine((v) => v !== 'lts', 'Python has no LTS releases: use a release like "3.13", a range or "latest"')
    .describe('The Python version you need: a release ("3.13", "3.12.8"), a range (">=3.12") or "current" or "latest". "current" (the default) is happy with any Python 3 and installs the newest release when there is none. "latest" upgrades when a newer release is out. Python has no LTS releases.')
    .optional(),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/python/python/README.md' })
  .describe('Makes sure Python is installed. Uses the Python you already have when it fits, else installs it with the tool you use (uv, pyenv or mise), or uv when you have none.');

export type PythonConfig = z.infer<typeof schema>;

const defaultConfig: Partial<PythonConfig> = {
  version: '3.13',
}

const exampleRelease: ExampleConfig = {
  title: 'Python 3.12 or newer',
  description: 'Use the Python you have when it is 3.12 or newer, else install the newest release with your Python version manager.',
  configs: [{
    type: 'python',
    version: '>=3.12',
  }]
}

const exampleWithVenv: ExampleConfig = {
  title: 'Python with a virtual environment',
  description: 'Make sure Python 3.13 is installed, then create a virtual environment for a project with it.',
  configs: [
    { type: 'python', version: '3.13' },
    { type: 'venv', envDir: '~/projects/my-app/.venv', dependsOn: ['python'] },
  ]
}

export class PythonResource extends RuntimeResource<PythonConfig> {
  getSettings(): ResourceSettings<PythonConfig> {
    return {
      id: 'python',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        version: { type: 'version', primary: true },
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['python3', 'cpython', 'interpreter', 'runtime'],
        homepage: 'https://www.python.org',
        defaultConfig,
        exampleConfigs: {
          example1: exampleRelease,
          example2: exampleWithVenv,
        },
      },
    }
  }

  protected override displayName(): string {
    return 'Python';
  }

  runtimeProviders(): RuntimeProvider[] {
    return [
      {
        // uv downloads prebuilt Pythons in seconds. It takes releases (prefixes): "3" is any Python 3, its newest when
        // none is installed. Its default (the python on PATH) is left alone
        type: 'uv',
        versions: 'pythonVersions',
        accepts: (version) => isNumericVersion(version) || version === 'current',
        version: (config) => (config.version ?? 'current') === 'current' ? '3' : config.version!,
      },
      // pyenv builds Python from source, so it is used for what uv can't take (ranges, latest) or when you use it
      { type: 'pyenv', versions: 'pythonVersions', default: 'global' },
      {
        type: 'mise-tool',
        versions: 'versions',
        parameters: { tool: 'python' },
        accepts: (version) => isNumericVersion(version) || version === 'latest',
        // Its versions replace the global versions of python in mise: only when the user declares it
        onlyWhenDeclared: true,
      },
    ];
  }

  defaultProvider(): string {
    return 'uv';
  }

  protected override async releases(): Promise<RuntimeReleases> {
    return pythonReleases();
  }

  async probe(): Promise<InstalledRuntime | null> {
    const $ = getPty();
    const { data: whichData, status: whichStatus } = await $.spawnSafe('command -v python3');
    const path = lastLine(whichData);
    if (whichStatus === SpawnStatus.ERROR || !path) {
      return null;
    }

    // Without the Command Line Tools, macOS's /usr/bin/python3 is a stub that opens an install dialog
    if (Utils.isMacOS() && path === '/usr/bin/python3' && (await $.spawnSafe('xcode-select -p')).status === SpawnStatus.ERROR) {
      return null;
    }

    const { data, status } = await $.spawnSafe('python3 --version 2>&1');
    const version = status === SpawnStatus.SUCCESS ? parsePythonVersion(data) : null;
    return version ? { version, path } : null;
  }
}

/** `Python 3.12.3` → 3.12.3 (prereleases like 3.14.0rc1 keep their numeric part) */
export function parsePythonVersion(output: string): null | string {
  return /Python\s+(\d+\.\d+(?:\.\d+)?)/.exec(output)?.[1] ?? null;
}
