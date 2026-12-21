import { describeResources, ResolveContext, Utils } from '@codifycli/plugin-core';
import { ResourceOperation } from '@codifycli/schemas';
import { describe, expect, it } from 'vitest';

import { CppResource, identifyCompiler } from './cpp.js';

function context(installed: string[], declared: string[] = []): ResolveContext {
  return {
    intent: 'apply',
    declared: declared.map((type) => ({ core: { type }, parameters: {} })),
    providers: {
      supports: (type) => type !== 'xcode-tools' || Utils.isMacOS(),
      plan: async (type) => ({
        operation: installed.includes(type) ? ResourceOperation.NOOP : ResourceOperation.CREATE,
        current: installed.includes(type) ? {} : null,
      }),
      installed: async () => null,
    },
  };
}

// No shell in unit tests: the probe finds nothing on PATH, so these cover the steps after it
class NoCompilerOnPath extends CppResource {
  override async probe(): Promise<null | string> {
    return null;
  }
}

describe('cpp', () => {
  it('is a virtual resource that resolves to xcode-tools, gcc or llvm', () => {
    const [{ definition }] = describeResources('default', [new CppResource()]);
    expect(definition).toMatchObject({ type: 'cpp', virtual: true, providers: ['xcode-tools', 'gcc', 'llvm'] });
  });

  it('installs the usual compiler of the OS', async () => {
    const resolution = await new NoCompilerOnPath().resolve({}, context([]));
    expect(resolution.resources?.map((r) => r.type)).toEqual([Utils.isMacOS() ? 'xcode-tools' : 'gcc']);
    expect((await new NoCompilerOnPath().resolve({ compiler: 'clang' }, context([]))).resources?.[0].type)
      .toBe(Utils.isMacOS() ? 'xcode-tools' : 'llvm');
    expect((await new NoCompilerOnPath().resolve({ compiler: 'gcc' }, context([]))).resources?.[0].type).toBe('gcc');
  });

  it('uses a declared installer, and is satisfied by an installed one', async () => {
    expect((await new NoCompilerOnPath().resolve({}, context([], ['llvm']))).resources?.[0]).toMatchObject({ type: 'llvm', parameters: {} });

    const resolution = await new NoCompilerOnPath().resolve({}, context(['llvm']));
    expect(resolution.satisfied).toEqual([{ item: 'cpp', by: 'llvm is installed' }]);
    expect(resolution.resources).toBeUndefined();
  });

  it('never removes a compiler', async () => {
    const resolution = await new NoCompilerOnPath().resolve({}, { ...context(['gcc']), intent: 'destroy' });
    expect(resolution.resources).toBeUndefined();
    expect(resolution.notes?.[0]).toContain('doesn\'t remove compilers');
  });

  it('tells Clang and GCC apart from --version', () => {
    expect(identifyCompiler('Apple clang version 16.0.0 (clang-1600.0.26.4)\nTarget: arm64-apple-darwin24.1.0'))
      .toEqual({ compiler: 'clang', description: 'Apple clang 16.0.0' });
    expect(identifyCompiler('Ubuntu clang version 18.1.3 (1ubuntu1)')).toEqual({ compiler: 'clang', description: 'Ubuntu clang 18.1.3' });
    expect(identifyCompiler('g++ (Ubuntu 13.3.0-6ubuntu2~24.04) 13.3.0\nCopyright (C) 2023')).toEqual({ compiler: 'gcc', description: 'GCC 13.3.0' });
    expect(identifyCompiler('c++ (GCC) 14.2.1 20240910')).toEqual({ compiler: 'gcc', description: 'GCC 14.2.1' });
    expect(identifyCompiler('bash: c++: command not found')).toBeNull();
  });
});
