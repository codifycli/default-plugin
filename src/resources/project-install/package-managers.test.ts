import { describe, expect, it } from 'vitest';

import {
  binaryFor,
  buildCheckCommand,
  buildInstallCommand,
  buildNodeVersionSwitch,
  computeHash,
  detectPackageManagers,
  ProjectFiles,
  resolvePackageManagers,
  wrapCommand,
  explainIgnoredBuilds,
} from './package-managers.js';

function files(names: string[], extra: Partial<ProjectFiles> = {}): ProjectFiles {
  return { names: new Set(names), ...extra };
}

describe('detectPackageManagers', () => {
  it('detects each Node.js lockfile', () => {
    expect(detectPackageManagers(files(['package.json', 'package-lock.json']))).toEqual(['npm']);
    expect(detectPackageManagers(files(['package.json', 'pnpm-lock.yaml']))).toEqual(['pnpm']);
    expect(detectPackageManagers(files(['package.json', 'yarn.lock']))).toEqual(['yarn']);
    expect(detectPackageManagers(files(['package.json', 'bun.lock']))).toEqual(['bun']);
    expect(detectPackageManagers(files(['package.json', 'bun.lockb']))).toEqual(['bun']);
  });

  it('falls back to npm for a package.json without a lockfile', () => {
    expect(detectPackageManagers(files(['package.json']))).toEqual(['npm']);
  });

  it('prefers the corepack packageManager field over lockfiles', () => {
    expect(detectPackageManagers(files(['package.json', 'package-lock.json'], {
      packageJson: { packageManager: 'pnpm@9.12.0' },
    }))).toEqual(['pnpm']);
  });

  it('ignores an unknown packageManager field', () => {
    expect(detectPackageManagers(files(['package.json', 'yarn.lock'], {
      packageJson: { packageManager: 'unknown@1.0.0' },
    }))).toEqual(['yarn']);
  });

  it('picks only one manager per ecosystem', () => {
    expect(detectPackageManagers(files(['package.json', 'pnpm-lock.yaml', 'package-lock.json']))).toEqual(['pnpm']);
    expect(detectPackageManagers(files(['pyproject.toml', 'uv.lock', 'requirements.txt']))).toEqual(['uv']);
  });

  it('detects Python managers', () => {
    expect(detectPackageManagers(files(['pyproject.toml', 'uv.lock']))).toEqual(['uv']);
    expect(detectPackageManagers(files(['pyproject.toml', 'poetry.lock']))).toEqual(['poetry']);
    expect(detectPackageManagers(files(['Pipfile']))).toEqual(['pipenv']);
    expect(detectPackageManagers(files(['Pipfile', 'Pipfile.lock']))).toEqual(['pipenv']);
    expect(detectPackageManagers(files(['requirements.txt']))).toEqual(['pip']);
  });

  it('detects Python managers from pyproject.toml tool tables', () => {
    expect(detectPackageManagers(files(['pyproject.toml'], { pyprojectToml: '[tool.poetry]\nname = "x"' }))).toEqual(['poetry']);
    expect(detectPackageManagers(files(['pyproject.toml'], { pyprojectToml: '[project]\nname = "x"\n\n[tool.uv]\ndev-dependencies = []' }))).toEqual(['uv']);
    expect(detectPackageManagers(files(['pyproject.toml'], { pyprojectToml: '[project]\nname = "x"' }))).toEqual([]);
  });

  it('detects bundler and go', () => {
    expect(detectPackageManagers(files(['Gemfile', 'Gemfile.lock']))).toEqual(['bundler']);
    expect(detectPackageManagers(files(['go.mod', 'go.sum']))).toEqual(['go']);
  });

  it('detects every ecosystem in a polyglot project', () => {
    expect(detectPackageManagers(files(['package.json', 'pnpm-lock.yaml', 'pyproject.toml', 'uv.lock', 'Gemfile', 'go.mod'])))
      .toEqual(['pnpm', 'uv', 'bundler', 'go']);
  });

  it('detects nothing in an empty directory', () => {
    expect(detectPackageManagers(files(['README.md']))).toEqual([]);
  });
});

describe('resolvePackageManagers', () => {
  it('uses detection when no explicit list is given', () => {
    expect(resolvePackageManagers('/p', files(['package.json', 'yarn.lock']))).toEqual(['yarn']);
    expect(resolvePackageManagers('/p', files(['package.json', 'yarn.lock']), [])).toEqual(['yarn']);
  });

  it('uses the explicit list, de-duplicated', () => {
    expect(resolvePackageManagers('/p', files(['package.json', 'package-lock.json', 'requirements.txt']), ['npm', 'pip', 'npm'])).toEqual(['npm', 'pip']);
  });

  it('allows overriding the detected manager in the same ecosystem', () => {
    expect(resolvePackageManagers('/p', files(['package.json', 'package-lock.json']), ['pnpm'])).toEqual(['pnpm']);
  });

  it('throws when an explicit manager has no project files', () => {
    expect(() => resolvePackageManagers('/p', files(['package.json']), ['bundler'])).toThrow(/"bundler"/);
  });
});

describe('buildInstallCommand', () => {
  const ctx = (names: string[], options = {}, extra = {}) => ({ files: files(names), options, ...extra });

  it('uses npm ci only for a frozen install with a lockfile', () => {
    expect(buildInstallCommand('npm', ctx(['package.json', 'package-lock.json'], { frozenLockfile: true }))).toBe('npm ci');
    expect(buildInstallCommand('npm', ctx(['package.json'], { frozenLockfile: true }))).toBe('npm install');
    expect(buildInstallCommand('npm', ctx(['package.json', 'package-lock.json']))).toBe('npm install');
  });

  it('builds frozen flags for each manager', () => {
    const frozen = { frozenLockfile: true };
    expect(buildInstallCommand('pnpm', ctx([], frozen))).toBe('pnpm install --frozen-lockfile');
    expect(buildInstallCommand('yarn', ctx([], frozen, { yarnBerry: false }))).toBe('yarn install --frozen-lockfile');
    expect(buildInstallCommand('yarn', ctx([], frozen, { yarnBerry: true }))).toBe('yarn install --immutable');
    expect(buildInstallCommand('bun', ctx([], frozen))).toBe('bun install --frozen-lockfile');
    expect(buildInstallCommand('uv', ctx([], frozen))).toBe('uv sync --locked');
    expect(buildInstallCommand('poetry', ctx([], frozen))).toBe('poetry check --lock && poetry install');
    expect(buildInstallCommand('pipenv', ctx([], frozen))).toBe('pipenv install --deploy');
    expect(buildInstallCommand('bundler', ctx([], frozen))).toBe('BUNDLE_FROZEN=true bundle install');
    expect(buildInstallCommand('go', ctx([], frozen))).toBe('go mod download');
  });

  it('appends quoted extra args', () => {
    expect(buildInstallCommand('pnpm', ctx([], { args: ['--prefer-offline', "it's"] })))
      .toBe(`pnpm install '--prefer-offline' 'it'\\''s'`);
  });

  it('creates the virtualenv if needed and installs requirements.txt for pip', () => {
    expect(buildInstallCommand('pip', ctx(['requirements.txt'], {}, { pipVirtualEnv: '/p/.venv' })))
      .toBe(`{ [ -f '/p/.venv/pyvenv.cfg' ] || python3 -m venv '/p/.venv'; } && '/p/.venv/bin/python' -m pip install -r requirements.txt`);
  });

  it('installs the project itself for pip when there is no requirements.txt', () => {
    expect(buildInstallCommand('pip', ctx(['pyproject.toml'], {}, { pipVirtualEnv: '/p/.venv' })))
      .toMatch(/-m pip install \.$/);
  });
});

describe('buildCheckCommand', () => {
  it('only exists for managers with a native read-only check', () => {
    expect(buildCheckCommand('uv', {})).toBe('uv sync --check');
    expect(buildCheckCommand('uv', { frozenLockfile: true, args: ['--all-extras'] })).toBe(`uv sync --check --locked '--all-extras'`);
    expect(buildCheckCommand('bundler', {})).toBe('bundle check');
    expect(buildCheckCommand('go', {})).toBe('GOPROXY=off go mod download');
    expect(buildCheckCommand('npm', {})).toBeUndefined();
    expect(buildCheckCommand('pip', {})).toBeUndefined();
  });
});

describe('Node version switching', () => {
  it('does nothing without a version file', () => {
    expect(buildNodeVersionSwitch(files(['package.json']))).toBeUndefined();
  });

  it('uses fnm or nvm for .nvmrc', () => {
    const cmd = buildNodeVersionSwitch(files(['.nvmrc']))!;
    expect(cmd).toContain('fnm use');
    expect(cmd).toContain('nvm use');
  });

  it('only uses fnm for .node-version, since nvm does not read it', () => {
    const cmd = buildNodeVersionSwitch(files(['.node-version']))!;
    expect(cmd).toContain('fnm use');
    expect(cmd).not.toContain('nvm use');
  });

  it('installs the version the project asks for only when applying', () => {
    const f = files(['.nvmrc']);
    const plan = buildNodeVersionSwitch(f)!;
    expect(plan).not.toContain('install');

    const apply = buildNodeVersionSwitch(f, { installNode: true })!;
    expect(apply).toContain('fnm use --install-if-missing');
    expect(apply).toContain('{ nvm use >/dev/null 2>&1 || nvm install >/dev/null; }');
    expect(wrapCommand('npm install', '/p', 'npm', f, { installNode: true })).toContain('nvm install');
  });

  it('is only added to Node.js commands', () => {
    const f = files(['.nvmrc']);
    expect(wrapCommand('npm install', '/p', 'npm', f)).toContain('fnm use');
    expect(wrapCommand('uv sync', '/p', 'uv', f)).toBe(`cd '/p' && uv sync`);
  });
});

describe('computeHash', () => {
  it('changes when the lockfile, the manager or the args change', () => {
    const base = computeHash('npm', [['package-lock.json', 'a']], {});
    expect(computeHash('npm', [['package-lock.json', 'a']], {})).toBe(base);
    expect(computeHash('npm', [['package-lock.json', 'b']], {})).not.toBe(base);
    expect(computeHash('pnpm', [['package-lock.json', 'a']], {})).not.toBe(base);
    expect(computeHash('npm', [['package-lock.json', 'a']], { args: ['--omit=dev'] })).not.toBe(base);
  });
});

describe('maven and gradle', () => {
  it('detects Maven from pom.xml and Gradle from its build files', () => {
    expect(detectPackageManagers(files(['pom.xml']))).toEqual(['maven']);
    expect(detectPackageManagers(files(['build.gradle']))).toEqual(['gradle']);
    expect(detectPackageManagers(files(['settings.gradle.kts', 'build.gradle.kts']))).toEqual(['gradle']);
  });

  it('picks Maven when a project has both a pom.xml and Gradle files', () => {
    expect(detectPackageManagers(files(['pom.xml', 'build.gradle']))).toEqual(['maven']);
  });

  it('detects a JVM manager next to other ecosystems', () => {
    expect(detectPackageManagers(files(['package.json', 'pnpm-lock.yaml', 'build.gradle.kts']))).toEqual(['pnpm', 'gradle']);
  });

  it('uses the project wrapper when there is one', () => {
    const ctx = { options: {} };
    expect(buildInstallCommand('maven', { ...ctx, files: files(['pom.xml', 'mvnw']) })).toBe('sh ./mvnw -B dependency:go-offline');
    expect(buildInstallCommand('maven', { ...ctx, files: files(['pom.xml']) })).toBe('mvn -B dependency:go-offline');
    expect(buildInstallCommand('gradle', { ...ctx, files: files(['build.gradle', 'gradlew']) })).toBe('sh ./gradlew --no-daemon dependencies');
    expect(buildInstallCommand('gradle', { ...ctx, files: files(['build.gradle']) })).toBe('gradle --no-daemon dependencies');
  });

  it('only needs Java when the project has a wrapper', () => {
    expect(binaryFor('maven', files(['pom.xml', 'mvnw']))).toBe('java');
    expect(binaryFor('maven', files(['pom.xml']))).toBe('mvn');
    expect(binaryFor('gradle', files(['build.gradle', 'gradlew']))).toBe('java');
    expect(binaryFor('gradle', files(['build.gradle']))).toBe('gradle');
    expect(binaryFor('npm', files(['package.json']))).toBe('npm');
  });

  it('checks Maven offline and uses the marker for Gradle', () => {
    expect(buildCheckCommand('maven', {}, files(['pom.xml', 'mvnw']))).toBe('sh ./mvnw -o -q -B dependency:go-offline');
    expect(buildCheckCommand('gradle', {}, files(['build.gradle']))).toBeUndefined();
  });

  it('rejects an explicit manager without its build file', () => {
    expect(() => resolvePackageManagers('/p', files(['package.json']), ['gradle'])).toThrow(/gradle/);
  });
});

describe('vcpkg and conan', () => {
  const ctx = { options: {} };

  it('detects C and C++ projects', () => {
    expect(detectPackageManagers(files(['vcpkg.json', 'CMakeLists.txt']))).toEqual(['vcpkg']);
    expect(detectPackageManagers(files(['conanfile.txt']))).toEqual(['conan']);
    expect(detectPackageManagers(files(['conanfile.py', 'conan.lock']))).toEqual(['conan']);
    expect(detectPackageManagers(files(['CMakeLists.txt']))).toEqual([]);
  });

  it('picks vcpkg when a project has both manifests', () => {
    expect(detectPackageManagers(files(['vcpkg.json', 'conanfile.txt']))).toEqual(['vcpkg']);
    expect(resolvePackageManagers('/p', files(['vcpkg.json', 'conanfile.txt']), ['conan'])).toEqual(['conan']);
  });

  it('builds the install commands', () => {
    expect(buildInstallCommand('vcpkg', { ...ctx, files: files(['vcpkg.json']) })).toBe('vcpkg install');
    expect(buildInstallCommand('conan', { ...ctx, files: files(['conanfile.txt']) })).toBe('conan install . --build=missing');
    expect(buildInstallCommand('conan', { files: files(['conanfile.py']), options: { args: ['-s', 'build_type=Debug'] } }))
      .toBe("conan install . --build=missing '-s' 'build_type=Debug'");
  });

  it('uses the lockfile-hash marker', () => {
    expect(buildCheckCommand('vcpkg', {})).toBeUndefined();
    expect(buildCheckCommand('conan', {})).toBeUndefined();
    expect(binaryFor('vcpkg', files(['vcpkg.json']))).toBe('vcpkg');
    expect(binaryFor('conan', files(['conanfile.txt']))).toBe('conan');
  });

  it('rejects a manager without its manifest', () => {
    expect(() => resolvePackageManagers('/p', files(['CMakeLists.txt']), ['vcpkg'])).toThrow(/vcpkg/);
    expect(() => resolvePackageManagers('/p', files(['vcpkg.json']), ['conan'])).toThrow(/conan/);
  });
});

describe('explainIgnoredBuilds', () => {
  const output = [
    'Lockfile is up to date, resolution step is skipped',
    '[ERR_PNPM_IGNORED_BUILDS] Ignored build scripts: esbuild@0.28.2, workerd@1.20261207.1, @parcel/watcher@2.5.1.',
    'Run "pnpm approve-builds" to pick which dependencies should be allowed to run scripts.',
  ].join('\n');

  it('names the packages and the command that approves them', () => {
    const message = explainIgnoredBuilds(output, '/Users/me/projects/site');
    expect(message).toContain('esbuild, workerd, @parcel/watcher');
    expect(message).toContain("cd '/Users/me/projects/site' && pnpm approve-builds esbuild workerd @parcel/watcher");
  });

  it('ignores other failures', () => {
    expect(explainIgnoredBuilds('ERR_PNPM_FETCH_404 Not found', '/tmp/site')).toBeUndefined();
  });

  it('still explains the error when the package list is missing', () => {
    expect(explainIgnoredBuilds('[ERR_PNPM_IGNORED_BUILDS]', '/tmp/site')).toContain("pnpm approve-builds`");
  });
});
