import { describeResources } from '@codifycli/plugin-core';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { createResources } from '../plugin-resources.js';

const RESOURCES_DIR = path.resolve(import.meta.dirname, '../resources');

// Resources that use brew without needing it: they only use it when it's already installed, or only to remove an
// install made by brew.
const BREW_EXCEPTIONS = new Set([
  'tart/tart.ts', // brew only to remove a previous brew install
  'terraform/terraform.ts', // brew only to remove a previous brew install
  'homebrew/homebrew.ts', // is homebrew
]);

// Resources that run git on Linux without requiring the git resource
const GIT_EXCEPTIONS = new Set([
  'git/git/git-resource.ts', // is git
]);

function resourceFiles(dir = RESOURCES_DIR): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'completions' ? [] : resourceFiles(full);
    return e.name.endsWith('.ts') && !e.name.endsWith('.test.ts') ? [full] : [];
  });
}

/** Resource files with their source, plus the helpers they use (stateful parameters in the same folder, jetbrains/common) */
// What each resource requires on each OS, as the registry gets it (whatever OS the tests run on)
const REQUIRES = new Map(describeResources('default', createResources()).map((d) => [d.definition.type, d.requires]));

/** The type of a resource that extends an abstract base resource (redis-family-resource.ts: redis) */
function subclassType(source: string): string {
  const base = source.match(/abstract class (\w+)(?:<[^{]*>)? extends Resource</)?.[1];
  if (!base) return '';
  const subclass = resourceFiles()
    .map((f) => fs.readFileSync(f, 'utf8'))
    .find((s) => new RegExp(`extends ${base}\\b`).test(s));
  return subclass?.match(/getSettings\(\)[\s\S]*?\bid: '([^']+)'/)?.[1] ?? '';
}

/** Whether the resource's `operatingSystems` include the OS. Resources that don't list them as a literal count as running there */
function runsOn(source: string, os: 'Darwin' | 'Linux'): boolean {
  const list = source.match(/operatingSystems:\s*\[([^\]]*)\]/)?.[1];
  return list === undefined || new RegExp(`OS\\.${os}\\b`).test(list);
}

type ResourceInfo = { file: string; source: string; requires: string[]; linuxRequires: string[] };

/** Resources that run on macOS (the macOS checks), or every resource with `all` (the Linux checks) */
function resources(all = false): ResourceInfo[] {
  return resourceFiles()
    .map((full) => ({ full, source: fs.readFileSync(full, 'utf8') }))
    .filter(({ source }) => /extends Resource</.test(source))
    // The macOS checks only apply to resources that run on macOS (aur, Linux only, clones with git), the Linux checks
    // to resources that run on Linux (Windows only resources like winget and wsl run on neither)
    .filter(({ source }) => runsOn(source, all ? 'Linux' : 'Darwin'))
    .map(({ full, source }) => {
      const folderSources = fs.readdirSync(path.dirname(full))
        .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
        .map((f) => fs.readFileSync(path.join(path.dirname(full), f), 'utf8'))
        // Helpers of the folder (parameters, utils), not the other resources in it
        .filter((s) => s === source || !/extends Resource</.test(s));
      const common = source.includes('JetBrainsCommon')
        ? [fs.readFileSync(path.join(RESOURCES_DIR, 'jetbrains/common/jetbrains-common.ts'), 'utf8')]
        : [];
      const type = source.match(/getSettings\(\)[\s\S]*?\bid: '([^']+)'/)?.[1] ?? subclassType(source);
      const byOs = REQUIRES.get(type) ?? {};
      const requires = byOs.macOS ?? [];
      const linuxRequires = byOs.linux ?? [];

      return { file: path.relative(RESOURCES_DIR, full), source: [...folderSources, ...common].join('\n'), requires, linuxRequires };
    });
}

describe('requires', () => {
  it('finds the resources', () => {
    expect(resources().length).toBeGreaterThan(50);
  });

  it.each(resources().filter((r) => !BREW_EXCEPTIONS.has(r.file)).map((r) => [r.file, r] as const))(
    '%s requires homebrew on macOS if it installs with brew',
    (_, { source, requires }) => {
      const usesBrew = /PackageManager\.BREW/.test(source) || /spawn(Safe)?\(\s*[`'"]brew /.test(source);
      if (usesBrew) {
        expect(requires).toContain('homebrew');
      }
    },
  );

  it.each(resources().map((r) => [r.file, r] as const))(
    '%s requires xcode-tools (or homebrew, which requires it) on macOS if it runs git',
    (_, { source, requires }) => {
      if (/spawn(Safe)?\(\s*[`'"]git /.test(source)) {
        expect(requires.some((t) => t === 'xcode-tools' || t === 'homebrew')).toBe(true);
      }
    },
  );

  it.each(resources(true).filter((r) => !GIT_EXCEPTIONS.has(r.file)).map((r) => [r.file, r] as const))(
    '%s requires git on Linux if it runs git',
    (_, { source, linuxRequires }) => {
      if (/spawn(Safe)?\(\s*[`'"]git /.test(source)) {
        expect(linuxRequires).toContain('git');
      }
    },
  );

  it.each(resources(true).filter((r) => r.file !== 'unzip/unzip.ts').map((r) => [r.file, r] as const))(
    '%s requires unzip on Linux if it runs unzip',
    (_, { source, linuxRequires }) => {
      if (/spawn(Safe)?\(\s*[`'"]unzip /.test(source) || /installViaPkgMgr\(\s*'unzip'/.test(source)) {
        expect(linuxRequires).toContain('unzip');
      }
    },
  );

  it.each(resources(true).map((r) => [r.file, r] as const))(
    '%s requires curl on Linux if it runs an install script',
    (_, { source, linuxRequires }) => {
      if (/runInstallScript\(/.test(source)) {
        expect(linuxRequires).toContain('curl');
      }
    },
  );
});
