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
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { lastLine, goReleases } from '../../../utils/runtime-releases.js';

export const schema = z.object({
  version: z
    .string()
    .refine((v) => v !== 'lts', 'Go has no LTS releases: use a release like "1.23", a range or "latest"')
    .describe('The Go version you need: a release ("1.23", "1.23.4"), a range (">=1.22") or "current" or "latest". "current" (the default) is happy with any Go and installs the newest release when there is none. "latest" upgrades when a newer release is out.')
    .optional(),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/go/go/README.md' })
  .describe('Makes sure Go is installed. Uses the Go you already have when it fits, else installs it with the version manager you use (goenv or mise), or goenv when you have none.');

export type GoConfig = z.infer<typeof schema>;

const defaultConfig: Partial<GoConfig> = {
  version: 'latest',
}

const exampleRange: ExampleConfig = {
  title: 'Go 1.22 or newer',
  description: 'Use the Go you have when it is 1.22 or newer, else install the newest release with goenv.',
  configs: [{
    type: 'go',
    version: '>=1.22',
  }]
}

const exampleTools: ExampleConfig = {
  title: 'Go with gopls and delve in a declared goenv',
  description: 'Declare goenv with the Go programs you want, and let go add the newest Go to it when you have none.',
  configs: [
    { type: 'goenv', packages: ['golang.org/x/tools/gopls@latest', 'github.com/go-delve/delve/cmd/dlv@latest'] },
    { type: 'go', version: 'latest' },
  ]
}

export class GoResource extends RuntimeResource<GoConfig> {
  getSettings(): ResourceSettings<GoConfig> {
    return {
      id: 'go',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        version: { type: 'version', primary: true },
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['golang', 'gopls', 'compiler', 'runtime'],
        homepage: 'https://go.dev',
        defaultConfig,
        exampleConfigs: {
          example1: exampleRange,
          example2: exampleTools,
        },
      },
    }
  }

  protected override displayName(): string {
    return 'Go';
  }

  runtimeProviders(): RuntimeProvider[] {
    return [
      { type: 'goenv', versions: 'goVersions', default: 'global' },
      {
        type: 'mise-tool',
        versions: 'versions',
        parameters: { tool: 'go' },
        accepts: (version) => isNumericVersion(version) || version === 'latest',
        // Its versions replace the global versions of go in mise: only when the user declares it
        onlyWhenDeclared: true,
      },
    ];
  }

  defaultProvider(): string {
    return 'goenv';
  }

  protected override async releases(): Promise<RuntimeReleases> {
    return goReleases();
  }

  async probe(): Promise<InstalledRuntime | null> {
    const $ = getPty();
    const { data: whichData, status: whichStatus } = await $.spawnSafe('command -v go');
    const path = lastLine(whichData);
    if (whichStatus === SpawnStatus.ERROR || !path) {
      return null;
    }

    const { data, status } = await $.spawnSafe('go version');
    const version = status === SpawnStatus.SUCCESS ? parseGoVersion(data) : null;
    return version ? { version, path } : null;
  }
}

/** `go version go1.23.4 darwin/arm64` → 1.23.4 */
export function parseGoVersion(output: string): null | string {
  return /\bgo(\d+\.\d+(?:\.\d+)?)/.exec(output)?.[1] ?? null;
}
