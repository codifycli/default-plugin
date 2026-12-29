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

import { lastLine } from './runtime-releases.js';

/** What tells a language apart: how to find it on PATH and what mise calls it */
export interface MiseLanguage {
  /** The resource type (ex: lua) */
  id: string;
  /** In messages (ex: Lua) */
  displayName: string;
  /** The tool in mise's registry (ex: lua, ghc for Haskell) */
  miseTool: string;
  /** The folder of the README, under src/resources (ex: lua/lua) */
  folder: string;
  /** The executable that tells whether it's installed */
  command: string;
  /** Prints the version (stderr included) */
  versionCommand: string;
  /** Finds the version in that output */
  parseVersion: (output: string) => null | string;
  /** An example release for descriptions (ex: 5.4) */
  exampleVersion: string;
  /** The schema's description: what the resource makes sure of */
  description: string;
  keywords: string[];
  homepage: string;
  /** Other virtual resources it needs (ex: erlang for elixir) */
  requires?: string[];
  example1: ExampleConfig;
  example2?: ExampleConfig;
  /** macOS ships a real one in /usr/bin (perl), not a stub that needs the Command Line Tools */
  realInUsrBin?: boolean;
  /** The release `latest` points to now, when there's a cheap way to know */
  releases?: () => Promise<RuntimeReleases>;
}

export interface MiseLanguageConfig {
  version?: string;
  [key: string]: unknown;
}

export function miseLanguageSchema(language: MiseLanguage) {
  return z.object({
    version: z
      .string()
      .refine(
        (v) => v === 'current' || v === 'latest' || isNumericVersion(v),
        `Use a release like "${language.exampleVersion}", "current" or "latest"`,
      )
      .describe(`The ${language.displayName} version you need: a release ("${language.exampleVersion}") or "current" or "latest". A partial release like "${language.exampleVersion}" is happy with any release that starts with it. "current" (the default) is happy with any ${language.displayName} and installs the newest release when there is none. "latest" upgrades when a newer release is out.`)
      .optional(),
  })
    .meta({ $comment: `https://github.com/codifycli/default-plugin/blob/main/src/resources/${language.folder}/README.md` })
    .describe(language.description);
}

/**
 * A language with no version manager of its own in the plugin (lua, zig, elixir...). Like node, it uses the one on your
 * PATH when it fits, whatever installed it (Homebrew, apt, the official installer). Otherwise it installs with mise,
 * which has all of them on macOS and Linux and installs mise first when it's missing.
 */
export abstract class MiseLanguageResource extends RuntimeResource<MiseLanguageConfig> {
  protected abstract readonly language: MiseLanguage;

  getSettings(): ResourceSettings<MiseLanguageConfig> {
    const { language } = this;
    return {
      id: language.id,
      operatingSystems: [OS.Darwin, OS.Linux],
      schema: miseLanguageSchema(language),
      ...(language.requires ? { requires: language.requires } : {}),
      parameterSettings: {
        version: { type: 'version', primary: true },
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: language.keywords,
        homepage: language.homepage,
        defaultConfig: { version: 'latest' },
        exampleConfigs: {
          example1: language.example1,
          ...(language.example2 ? { example2: language.example2 } : {}),
        },
      },
    };
  }

  protected override displayName(): string {
    return this.language.displayName;
  }

  runtimeProviders(): RuntimeProvider[] {
    return [{
      type: 'mise-tool',
      versions: 'versions',
      parameters: { tool: this.language.miseTool },
      // mise takes releases and its own keyword; "current" installs its newest release when there's none
      accepts: (version) => isNumericVersion(version) || version === 'latest' || version === 'current',
      version: (config) => (config.version ?? 'current') === 'current' ? 'latest' : config.version!,
    }];
  }

  defaultProvider(): string {
    return 'mise-tool';
  }

  protected override async releases(): Promise<null | RuntimeReleases> {
    return this.language.releases ? this.language.releases() : null;
  }

  async probe(): Promise<InstalledRuntime | null> {
    const $ = getPty();
    const { data: whichData, status: whichStatus } = await $.spawnSafe(`command -v ${this.language.command}`);
    const path = lastLine(whichData);
    if (whichStatus === SpawnStatus.ERROR || !path) {
      return null;
    }

    // Without the Command Line Tools, macOS's tools in /usr/bin are stubs that open an install dialog
    if (Utils.isMacOS() && !this.language.realInUsrBin && path.startsWith('/usr/bin/') && (await $.spawnSafe('xcode-select -p')).status === SpawnStatus.ERROR) {
      return null;
    }

    const { data, status } = await $.spawnSafe(`${this.language.versionCommand} 2>&1`);
    const version = status === SpawnStatus.SUCCESS ? this.language.parseVersion(data) : null;
    return version ? { version, path } : null;
  }
}

/** The first release number in a line that matches `pattern` (group 1) */
export function versionFrom(pattern: RegExp): (output: string) => null | string {
  return (output) => pattern.exec(output)?.[1] ?? null;
}
