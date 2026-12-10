import {
  CreatePlan,
  ExampleConfig,
  FileUtils,
  getPty,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  Utils,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';

import { LLVM_VERSIONS, llvmBasePackages, llvmPathLine, readLlvmPathLine } from './llvm-packages.js';
import { requiresOnMacOS } from '../../../utils/requires.js';
import { CompilerVersionsParameter } from '../major-versions.js';
import { arePackagesInstalled, detectSystemPackageManager, installPackages, uninstallPackages } from '../system-packages.js';

export const schema = z.object({
  versions: z
    .array(z.string().regex(/^\d+$/, 'Use a major version such as "18"').describe('An LLVM major version, e.g. "18".'))
    .describe('LLVM major versions to install next to the default one (e.g. ["18"]). On Linux each adds clang-<version>, clang-format-<version> and the other tools with a version suffix.')
    .optional(),
  overrideAppleClang: z
    .boolean()
    .describe('macOS only: put Homebrew\'s clang in front of Apple\'s clang on PATH. When false (the default), Homebrew\'s LLVM is added at the end of PATH, so clang-format, clang-tidy and clangd work and clang stays Apple\'s.')
    .optional(),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/cpp/llvm/README.md' })
  .describe('Installs LLVM and Clang, the C and C++ compiler (clang, clang++) with its tools: clang-format, clang-tidy, clangd, lld and lldb.');

export type LlvmConfig = z.infer<typeof schema>;

const defaultConfig: Partial<LlvmConfig> = {
  versions: [],
  overrideAppleClang: false,
};

const exampleFormatting: ExampleConfig = {
  title: 'Clang with formatting and linting tools',
  description: 'Install Clang with clang-format, clang-tidy and clangd, and use Homebrew\'s newer clang instead of Apple\'s on a Mac.',
  configs: [{
    type: 'llvm',
    overrideAppleClang: true,
  }],
};

const exampleVcpkg: ExampleConfig = {
  title: 'Clang, CMake and vcpkg',
  description: 'Set up a C++ toolchain with Clang, CMake with Ninja, and vcpkg with a few common libraries.',
  configs: [
    { type: 'llvm' },
    { type: 'cmake', ninja: true },
    { type: 'vcpkg', packages: ['fmt', 'spdlog'] },
  ],
};

export class LlvmResource extends Resource<LlvmConfig> {
  getSettings(): ResourceSettings<LlvmConfig> {
    return {
      id: 'llvm',
      requires: requiresOnMacOS('homebrew'),
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        versions: { stateful: new CompilerVersionsParameter<LlvmConfig>(LLVM_VERSIONS), order: 1, primary: true, destroyItems: true },
        overrideAppleClang: { type: 'boolean', default: false, canModify: true },
      },
      destroy: {
        removeStatefulParametersFirst: true,
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['c', 'c++', 'cpp', 'clang++', 'clang-format', 'clang-tidy', 'clangd', 'lldb', 'compiler', 'toolchain'],
        homepage: 'https://llvm.org',
        defaultConfig,
        exampleConfigs: {
          example1: exampleFormatting,
          example2: exampleVcpkg,
        },
      },
    };
  }

  override async refresh(parameters: Partial<LlvmConfig>): Promise<Partial<LlvmConfig> | null> {
    // Ask the package manager, not PATH: a clang from somewhere else (a CI image, a manual install) can't be removed
    // with it, so destroy would never converge.
    const pm = await detectSystemPackageManager();
    if (!(await arePackagesInstalled(pm, llvmBasePackages(pm)))) {
      return null;
    }

    if (pm !== 'brew') {
      // overrideAppleClang means nothing on Linux: echo it so it never shows up as a change.
      return { overrideAppleClang: parameters.overrideAppleClang ?? false };
    }

    const shellRc = await fs.readFile(Utils.getPrimaryShellRc(), 'utf8').catch(() => '');
    const pathLine = readLlvmPathLine(shellRc, await llvmBinDir());
    return { overrideAppleClang: pathLine?.overrideAppleClang ?? false };
  }

  override async create(plan: CreatePlan<LlvmConfig>): Promise<void> {
    const pm = await detectSystemPackageManager();
    await installPackages(pm, llvmBasePackages(pm));

    if (pm === 'brew') {
      await writePathLine(plan.desiredConfig.overrideAppleClang ?? false);
    }
  }

  override async modify(pc: ParameterChange<LlvmConfig>, _plan: ModifyPlan<LlvmConfig>): Promise<void> {
    if (pc.name === 'overrideAppleClang' && Utils.isMacOS()) {
      await writePathLine(pc.newValue ?? false);
    }
  }

  override async destroy(): Promise<void> {
    const pm = await detectSystemPackageManager();
    if (pm === 'brew') {
      await removePathLines(await llvmBinDir());
    }

    await uninstallPackages(pm, llvmBasePackages(pm));
  }
}

/** Homebrew's LLVM is keg-only (not linked into PATH), so Codify adds its bin folder to the shell startup file. */
async function llvmBinDir(): Promise<string> {
  const $ = getPty();
  const { data } = await $.spawn('brew --prefix', { interactive: true });
  return `${data.trim()}/opt/llvm/bin`;
}

async function writePathLine(overrideAppleClang: boolean): Promise<void> {
  const binDir = await llvmBinDir();
  await removePathLines(binDir);
  Utils.log(`Adding ${binDir} to PATH in ${Utils.getPrimaryShellRc()}${overrideAppleClang ? ', in front of Apple clang' : ''}.`);
  await FileUtils.addToShellRc(llvmPathLine(binDir, overrideAppleClang));
}

async function removePathLines(binDir: string): Promise<void> {
  if (!(await FileUtils.fileExists(Utils.getPrimaryShellRc()))) {
    return;
  }

  await FileUtils.removeLineFromShellRc(llvmPathLine(binDir, true));
  await FileUtils.removeLineFromShellRc(llvmPathLine(binDir, false));
}
