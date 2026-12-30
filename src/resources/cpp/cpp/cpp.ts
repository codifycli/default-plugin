import {
  ExampleConfig,
  getPty,
  Resolution,
  ResolveContext,
  ResourceSettings,
  SpawnStatus,
  Utils,
  VirtualResource,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory, ResourceOperation } from '@codifycli/schemas';

import { lastLine } from '../../../utils/runtime-releases.js';

export const schema = z.object({
  compiler: z
    .enum(['gcc', 'clang'])
    .describe('The compiler you need: gcc (GCC, g++) or clang (Clang, clang++). Leave it out to accept any C and C++ compiler that is already installed.')
    .optional(),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/cpp/cpp/README.md' })
  .describe('Makes sure a C and C++ compiler is installed. Uses the compiler you already have, else installs the usual one for your system: the Xcode Command Line Tools (Clang) on macOS, GCC on Linux.');

export type CppConfig = z.infer<typeof schema>;

type Compiler = NonNullable<CppConfig['compiler']>;

const defaultConfig: Partial<CppConfig> = {}

const exampleCmake: ExampleConfig = {
  title: 'A C++ compiler with CMake',
  description: 'Make sure a C++ compiler is installed, whichever you have, and add CMake with Ninja to build projects.',
  configs: [
    { type: 'cpp' },
    { type: 'cmake', ninja: true, dependsOn: ['cpp'] },
  ]
}

const exampleGcc: ExampleConfig = {
  title: 'GCC specifically',
  description: 'Require GCC, for projects that only build with it. On macOS that installs Homebrew\'s GCC next to Apple\'s Clang.',
  configs: [{ type: 'cpp', compiler: 'gcc' }],
}

/** The resources that install each compiler, in the order they are preferred on this OS */
function installersOf(compiler: Compiler | undefined): string[] {
  if (compiler === 'gcc') {
    return ['gcc'];
  }

  if (compiler === 'clang') {
    return Utils.isMacOS() ? ['xcode-tools', 'llvm'] : ['llvm'];
  }

  return Utils.isMacOS() ? ['xcode-tools', 'gcc', 'llvm'] : ['gcc', 'llvm'];
}

/**
 * A C and C++ compiler. Unlike runtimes there is no version to match: a compiler that works is enough, so this resolves
 * to nothing when one is on PATH or one of the installers already has it, else to the installer the user declares,
 * else the usual one for the OS (the Command Line Tools on macOS, GCC on Linux). Compilers are never removed through it.
 */
export class CppResource extends VirtualResource<CppConfig> {
  getSettings(): ResourceSettings<CppConfig> {
    return {
      id: 'cpp',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        compiler: { primary: true },
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['c', 'c++', 'compiler', 'gcc', 'clang', 'g++', 'build-essential'],
        homepage: 'https://isocpp.org',
        defaultConfig,
        exampleConfigs: {
          example1: exampleCmake,
          example2: exampleGcc,
        },
      },
    }
  }

  providerTypes(): string[] {
    return ['xcode-tools', 'gcc', 'llvm'];
  }

  async resolve(config: Partial<CppConfig>, context: ResolveContext): Promise<Resolution> {
    if (context.intent === 'destroy') {
      return { notes: ['cpp doesn\'t remove compilers. To remove one, uninstall gcc, llvm or xcode-tools.'] };
    }

    const wanted = config.compiler ? describeCompiler(config.compiler) : 'A C++ compiler';
    const onPath = await this.probe(config.compiler).catch(() => null);
    if (onPath) {
      return { satisfied: [{ item: 'cpp', by: onPath }] };
    }

    const installers = installersOf(config.compiler).filter((type) => context.providers.supports(type));

    const declared = installers.find((type) => context.declared.some((d) => d.core.type === type));
    if (declared) {
      return { resources: [{ type: declared, parameters: {}, reason: `${declared} is in your config` }] };
    }

    // Installed but not on PATH (Homebrew's GCC is gcc-14, not g++)
    const plans = await Promise.all(installers.map(async (type) => ({
      type,
      plan: await context.providers.plan(type, {}).catch(() => null),
    })));
    const installed = plans.find(({ plan }) => plan?.operation === ResourceOperation.NOOP);
    if (installed) {
      return { satisfied: [{ item: 'cpp', by: `${installed.type} is installed` }] };
    }

    const fallback = installers[0];
    if (!fallback) {
      throw new Error(`None of the resources that install ${config.compiler ?? 'a compiler'} supports this system.`);
    }

    return {
      resources: [{
        type: fallback,
        parameters: {},
        reason: `${wanted} isn't installed. ${fallback} is the usual one here`,
      }],
    };
  }

  override async current(config: Partial<CppConfig>): Promise<null | Partial<CppConfig>> {
    const found = await this.probe(config.compiler).catch(() => null);
    return found ? { ...(config.compiler ? { compiler: config.compiler } : {}) } : null;
  }

  /** The compiler on PATH that fits, as a description (ex: Apple clang 16.0.0 (/usr/bin/c++)), or null */
  async probe(compiler: Compiler | undefined): Promise<null | string> {
    const $ = getPty();
    const command = compiler === 'gcc' ? 'g++' : (compiler === 'clang' ? 'clang++' : 'c++');

    const { data: whichData, status: whichStatus } = await $.spawnSafe(`command -v ${command}`);
    const path = lastLine(whichData);
    if (whichStatus === SpawnStatus.ERROR || !path) {
      return null;
    }

    // Without the Command Line Tools, macOS's compilers in /usr/bin are stubs that open an install dialog
    if (Utils.isMacOS() && path.startsWith('/usr/bin/') && (await $.spawnSafe('xcode-select -p')).status === SpawnStatus.ERROR) {
      return null;
    }

    const { data, status } = await $.spawnSafe(`${command} --version 2>&1`);
    if (status === SpawnStatus.ERROR) {
      return null;
    }

    const identified = identifyCompiler(data);
    // macOS's g++ is Clang under another name
    if (!identified || (compiler && identified.compiler !== compiler)) {
      return null;
    }

    return `${identified.description} (${path})`;
  }
}

function describeCompiler(compiler: Compiler): string {
  return compiler === 'gcc' ? 'GCC' : 'Clang';
}

/**
 * What `c++ --version` says it is: `Apple clang version 16.0.0 (clang-1600.0.26.4)`,
 * `Ubuntu clang version 18.1.3 (1ubuntu1)`, `g++ (Ubuntu 13.3.0-6ubuntu2~24.04) 13.3.0`, `c++ (GCC) 14.2.1 20240910`.
 */
export function identifyCompiler(output: string): null | { compiler: Compiler; description: string } {
  const clang = /^(.*clang) version (\d+(?:\.\d+)*)/m.exec(output);
  if (clang) {
    return { compiler: 'clang', description: `${clang[1].trim()} ${clang[2]}` };
  }

  const gcc = /^(?:g\+\+|c\+\+|gcc)(?:-\d+)? \(([^)]*)\) (\d+(?:\.\d+)*)/m.exec(output);
  if (gcc) {
    return { compiler: 'gcc', description: `GCC ${gcc[2]}` };
  }

  return null;
}
