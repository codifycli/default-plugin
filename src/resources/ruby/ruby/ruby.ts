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

import { lastLine, rubyReleases } from '../../../utils/runtime-releases.js';

export const schema = z.object({
  version: z
    .string()
    .refine((v) => v !== 'lts', 'Ruby has no LTS releases: use a release like "3.4", a range or "latest"')
    .describe('The Ruby version you need: a release ("3.4", "3.3.6"), a range (">=3.3") or "current" or "latest". "current" (the default) is happy with any Ruby and installs the newest release when there is none. "latest" upgrades when a newer release is out.')
    .optional(),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/ruby/ruby/README.md' })
  .describe('Makes sure Ruby is installed. Uses the Ruby you already have when it fits, else installs it with the version manager you use (rbenv or mise), or rbenv when you have none.');

export type RubyConfig = z.infer<typeof schema>;

const defaultConfig: Partial<RubyConfig> = {
  version: 'latest',
}

const exampleRange: ExampleConfig = {
  title: 'Ruby 3.3 or newer',
  description: 'Use the Ruby you have when it is 3.3 or newer, else install the newest release with rbenv.',
  configs: [{
    type: 'ruby',
    version: '>=3.3',
  }]
}

const exampleRails: ExampleConfig = {
  title: 'Ruby with Rails in a declared rbenv',
  description: 'Declare rbenv with the gems you want, and let ruby add the newest Ruby to it when you have none.',
  configs: [
    { type: 'rbenv', gems: ['bundler', 'rails'] },
    { type: 'ruby', version: 'latest' },
  ]
}

export class RubyResource extends RuntimeResource<RubyConfig> {
  getSettings(): ResourceSettings<RubyConfig> {
    return {
      id: 'ruby',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        version: { type: 'version', primary: true },
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['rails', 'gem', 'interpreter', 'runtime'],
        homepage: 'https://www.ruby-lang.org',
        defaultConfig,
        exampleConfigs: {
          example1: exampleRange,
          example2: exampleRails,
        },
      },
    }
  }

  protected override displayName(): string {
    return 'Ruby';
  }

  runtimeProviders(): RuntimeProvider[] {
    return [
      { type: 'rbenv', versions: 'rubyVersions', default: 'global' },
      {
        type: 'mise-tool',
        versions: 'versions',
        parameters: { tool: 'ruby' },
        accepts: (version) => isNumericVersion(version) || version === 'latest',
        // Its versions replace the global versions of ruby in mise: only when the user declares it
        onlyWhenDeclared: true,
      },
    ];
  }

  defaultProvider(): string {
    return 'rbenv';
  }

  protected override async releases(): Promise<RuntimeReleases> {
    return rubyReleases();
  }

  async probe(): Promise<InstalledRuntime | null> {
    const $ = getPty();
    const { data: whichData, status: whichStatus } = await $.spawnSafe('command -v ruby');
    const path = lastLine(whichData);
    if (whichStatus === SpawnStatus.ERROR || !path) {
      return null;
    }

    const { data, status } = await $.spawnSafe('ruby --version');
    const version = status === SpawnStatus.SUCCESS ? parseRubyVersion(data) : null;
    return version ? { version, path } : null;
  }
}

/** `ruby 3.3.6 (2024-11-05 revision 75015d4c1f) [arm64-darwin24]` → 3.3.6 */
export function parseRubyVersion(output: string): null | string {
  return /ruby\s+(\d+\.\d+(?:\.\d+)?)/.exec(output)?.[1] ?? null;
}
