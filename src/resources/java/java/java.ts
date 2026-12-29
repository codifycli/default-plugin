import {
  currentVersion,
  ExampleConfig,
  getPty,
  InstalledRuntime,
  isNumericVersion,
  ResourceSettings,
  RuntimeProvider,
  RuntimeResource,
  SpawnStatus,
  Utils,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

/** Builds mise can install, named like mise names them (`temurin-21`) */
export const JAVA_DISTRIBUTIONS = ['temurin', 'zulu', 'corretto', 'liberica', 'microsoft', 'oracle', 'sapmachine', 'openjdk'] as const;
export type JavaDistribution = typeof JAVA_DISTRIBUTIONS[number];

const DEFAULT_DISTRIBUTION: JavaDistribution = 'temurin';

/** Installed when the config asks for no release and there is no Java: the newest LTS release (25, September 2025) */
export const DEFAULT_JAVA_RELEASE = '25';

export const schema = z.object({
  version: z
    .string()
    .regex(/^\d+(\.\d+)*$/, 'Use a Java release number like 21 or 17.0.2')
    .describe(`The Java release you need, like 21, 17 or 21.0.5. A major version like 21 is happy with any 21.x build. Leave it out to accept any Java: when there is none, Java ${DEFAULT_JAVA_RELEASE} (the newest LTS release) is installed.`)
    .optional(),
  distribution: z
    .enum(JAVA_DISTRIBUTIONS)
    .describe('Whose build of Java: temurin (Eclipse Adoptium), zulu (Azul), corretto (Amazon), liberica (BellSoft), microsoft, oracle, sapmachine or openjdk. Leave it out to accept any build that is already installed; Codify installs temurin when there is none.')
    .optional(),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/java/java/README.md' })
  .describe('Makes sure a Java JDK is installed. Uses the Java you already have when it fits, else installs it with mise, or with jenv when your config uses it.');

export type JavaConfig = z.infer<typeof schema>;

const defaultConfig: Partial<JavaConfig> = {
  version: '21',
}

const exampleRelease: ExampleConfig = {
  title: 'Java 21',
  description: 'Use the Java 21 you have, whoever built it, or install Eclipse Temurin 21 with mise when there is none.',
  configs: [{
    type: 'java',
    version: '21',
  }]
}

const exampleDistribution: ExampleConfig = {
  title: 'Amazon Corretto 17 for a Gradle project',
  description: 'Make sure Amazon Corretto 17 is installed, then build an Android or Spring project that needs it.',
  configs: [
    { type: 'java', version: '17', distribution: 'corretto' },
    { type: 'project-install', directory: '~/projects/my-app', dependsOn: ['java'] },
  ]
}

export class JavaResource extends RuntimeResource<JavaConfig> {
  getSettings(): ResourceSettings<JavaConfig> {
    return {
      id: 'java',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        version: { type: 'version' },
        distribution: { primary: true },
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['jdk', 'jre', 'jvm', 'openjdk', 'temurin', 'corretto', 'zulu'],
        homepage: 'https://openjdk.org',
        defaultConfig,
        exampleConfigs: {
          example1: exampleRelease,
          example2: exampleDistribution,
        },
      },
    }
  }

  protected override displayName(): string {
    return 'Java';
  }

  runtimeProviders(): RuntimeProvider[] {
    return [
      {
        type: 'mise-tool',
        versions: 'versions',
        parameters: { tool: 'java' },
        version: (config) => `${config.distribution ?? DEFAULT_DISTRIBUTION}-${config.version ?? DEFAULT_JAVA_RELEASE}`,
      },
      {
        // jenv installs OpenJDK for a version number (Homebrew's openjdk@21, apt's openjdk-21-jdk)
        type: 'jenv',
        versions: 'add',
        accepts: (version, config) => isNumericVersion(version) && takesOpenJdk(config),
        matches: (config) => takesOpenJdk(config),
        onlyWhenDeclared: true,
      },
    ];
  }

  defaultProvider(): string {
    return 'mise-tool';
  }

  protected override fits(config: Partial<JavaConfig>, installed: InstalledRuntime): boolean {
    return super.fits(config, installed) && (!config.distribution || config.distribution === installed.variant);
  }

  protected override describeWanted(config: Partial<JavaConfig>): string {
    // Without a version, messages only name Java (RuntimeResource.named)
    return config.distribution ? `${config.version ?? ''} (${config.distribution})`.trim() : config.version ?? 'current';
  }

  override async current(config: Partial<JavaConfig>): Promise<null | Partial<JavaConfig>> {
    const installed = await this.probe().catch(() => null);
    if (!installed) {
      return null;
    }

    return {
      version: currentVersion(config.version, installed.version),
      ...(config.distribution && installed.variant ? { distribution: installed.variant as JavaDistribution } : {}),
    };
  }

  async probe(): Promise<InstalledRuntime | null> {
    const $ = getPty();
    const { data: whichData, status: whichStatus } = await $.spawnSafe('command -v java');
    const path = lastLine(whichData);
    if (whichStatus === SpawnStatus.ERROR || !path) {
      return null;
    }

    // Without a JDK, macOS's /usr/bin/java is a stub that offers to install one: ask java_home first
    if (Utils.isMacOS() && path === '/usr/bin/java'
      && (await $.spawnSafe('/usr/libexec/java_home')).status === SpawnStatus.ERROR) {
      return null;
    }

    const { data, status } = await $.spawnSafe('java -version 2>&1');
    const version = status === SpawnStatus.SUCCESS ? parseJavaVersion(data) : null;
    if (!version) {
      return null;
    }

    return { version, path, variant: parseJavaDistribution(data) };
  }
}

// The JVM prints the options it picked up from the environment (JAVA_TOOL_OPTIONS, _JAVA_OPTIONS) before the version.
// They can hold paths and vendor names
function withoutNotices(output: string): string {
  return output.split(/\r?\n/).filter((line) => !line.startsWith('Picked up ')).join('\n');
}

function takesOpenJdk(config: Record<string, unknown>): boolean {
  return !config.distribution || config.distribution === 'openjdk';
}

function lastLine(output: string): string | undefined {
  return output.trim().split(/\r?\n/).at(-1)?.trim() || undefined;
}

/**
 * The release from `java -version` (`openjdk version "21.0.5" 2024-10-15`). Java 8 and older call themselves 1.8:
 * `1.8.0_392` is 8.0.392.
 */
export function parseJavaVersion(output: string): null | string {
  const quoted = /version "([^"]+)"/.exec(withoutNotices(output))?.[1];
  if (!quoted) {
    return null;
  }

  const legacy = /^1\.(\d+)(?:\.(\d+))?(?:_(\d+))?/.exec(quoted);
  if (legacy) {
    return [legacy[1], legacy[2], legacy[3]].filter((p) => p !== undefined).join('.');
  }

  return /^\d+(\.\d+)*/.exec(quoted)?.[0] ?? null;
}

/** Whose build `java -version` names on its runtime line, or undefined when it doesn't say */
export function parseJavaDistribution(output: string): JavaDistribution | undefined {
  const text = withoutNotices(output).toLowerCase();
  const vendors: Array<[JavaDistribution, string[]]> = [
    ['temurin', ['temurin', 'adoptium']],
    ['zulu', ['zulu']],
    ['corretto', ['corretto']],
    ['liberica', ['liberica', 'bellsoft']],
    ['microsoft', ['microsoft']],
    ['sapmachine', ['sapmachine']],
    ['oracle', ['java(tm) se']],
  ];

  for (const [distribution, names] of vendors) {
    if (names.some((name) => text.includes(name))) {
      return distribution;
    }
  }

  return text.includes('openjdk') ? 'openjdk' : undefined;
}
