import { describe, expect, it } from 'vitest';

import { ProjectFiles } from '../project-install/package-managers.js';
import {
  hasNextConfig,
  isNextProject,
  isOpenNextProject,
  disableCacheComponents,
  isUnverifiedEmailError,
  openNextPreinstallCommand,
  needsOpenNext,
  setWranglerName,
  buildDeployCommand,
  buildScaffoldCommand,
  compareVersions,
  defaultBuildCommand,
  hasWranglerConfig,
  interpretDeploymentsList,
  parseWhoami,
} from './wrangler-utils.js';

function files(names: string[], packageJson?: Record<string, unknown>): ProjectFiles {
  return { names: new Set(names), packageJson };
}

describe('parseWhoami', () => {
  it('parses a logged in OAuth user', () => {
    const output = JSON.stringify({
      loggedIn: true,
      authType: 'OAuth Token',
      email: 'user@example.com',
      accounts: [{ id: 'abc123', name: 'My Account' }],
      tokenPermissions: ['workers:write'],
    });

    expect(parseWhoami(output)).toEqual({
      authType: 'OAuth Token',
      email: 'user@example.com',
      accounts: [{ id: 'abc123', name: 'My Account' }],
    });
  });

  it('ignores lines printed around the JSON', () => {
    const output = '▲ [WARNING] A newer version of wrangler is available\n{"loggedIn":true,"accounts":[]}\n';
    expect(parseWhoami(output)).toEqual({ accounts: [], authType: undefined, email: undefined });
  });

  it('returns null when logged out or unreadable', () => {
    expect(parseWhoami('{"loggedIn":false}')).toBeNull();
    expect(parseWhoami('You are not authenticated. Please run `wrangler login`.')).toBeNull();
    expect(parseWhoami('{not json}')).toBeNull();
    expect(parseWhoami('')).toBeNull();
  });

  it('drops malformed accounts', () => {
    const output = '{"loggedIn":true,"accounts":[{"id":"a","name":"A"},{"name":"no id"},null,{"id":"b"}]}';
    expect(parseWhoami(output)?.accounts).toEqual([{ id: 'a', name: 'A' }, { id: 'b', name: '' }]);
  });
});

describe('interpretDeploymentsList', () => {
  it('treats success as an existing Worker', () => {
    expect(interpretDeploymentsList(true, '[]')).toBe('exists');
  });

  it('detects a missing Worker', () => {
    expect(interpretDeploymentsList(false, '✘ [ERROR] A request to the Cloudflare API failed.\n  This Worker does not exist on your account. [code: 10007]')).toBe('missing');
    expect(interpretDeploymentsList(false, 'workers.api.error.script_not_found [code: 10007]')).toBe('missing');
  });

  it('detects the multiple accounts error', () => {
    expect(interpretDeploymentsList(false, 'More than one account available but unable to select one in non-interactive mode.')).toBe('multiple-accounts');
  });

  it('returns unknown for other failures', () => {
    expect(interpretDeploymentsList(false, 'zsh: command not found: wrangler')).toBe('unknown');
    expect(interpretDeploymentsList(false, 'You are not authenticated.')).toBe('unknown');
  });
});

describe('compareVersions', () => {
  it('compares node versions', () => {
    expect(compareVersions('v22.12.0', '22.12.0')).toBe(0);
    expect(compareVersions('v22.11.9', '22.12.0')).toBeLessThan(0);
    expect(compareVersions('v24.1.0', '22.12.0')).toBeGreaterThan(0);
    expect(compareVersions('v20.18.1', '22.12.0')).toBeLessThan(0);
    expect(compareVersions('22.12', '22.12.0')).toBe(0);
  });
});

describe('buildScaffoldCommand', () => {
  it('scaffolds a framework for Workers without deploying', () => {
    expect(buildScaffoldCommand('my-site', 'astro'))
      .toBe("npm create cloudflare@latest -- 'my-site' --framework=astro --platform=workers --no-deploy --no-open");
  });

  it('scaffolds plain Workers in TypeScript', () => {
    expect(buildScaffoldCommand('my-api', 'worker'))
      .toBe("npm create cloudflare@latest -- 'my-api' --type=hello-world --lang=ts --no-deploy --no-open");
    expect(buildScaffoldCommand('my-api', 'worker-api'))
      .toBe("npm create cloudflare@latest -- 'my-api' --type=openapi --lang=ts --no-deploy --no-open");
    expect(buildScaffoldCommand('my-cron', 'worker-cron'))
      .toBe("npm create cloudflare@latest -- 'my-cron' --type=scheduled --lang=ts --no-deploy --no-open");
    expect(buildScaffoldCommand('my-do', 'worker-durable-object'))
      .toBe("npm create cloudflare@latest -- 'my-do' --type=hello-world-durable-object --lang=ts --no-deploy --no-open");
    expect(buildScaffoldCommand('my-flow', 'worker-workflow'))
      .toBe("npm create cloudflare@latest -- 'my-flow' --type=hello-world-workflows --lang=ts --no-deploy --no-open");
  });

  it('uses the assets-only starter for static sites', () => {
    expect(buildScaffoldCommand('my-site', 'static'))
      .toBe("npm create cloudflare@latest -- 'my-site' --type=hello-world-assets-only --no-deploy --no-open");
  });
});

describe('buildDeployCommand', () => {
  it('deploys with the configured name', () => {
    expect(buildDeployCommand({ name: 'my-site', wranglerBinary: 'wrangler' })).toBe("wrangler deploy --name 'my-site'");
  });

  it('adds assets and a compatibility date for config-less static sites', () => {
    expect(buildDeployCommand({ name: 'my-site', wranglerBinary: 'wrangler', assets: './public', compatibilityDate: '2026-11-26' }))
      .toBe("wrangler deploy --name 'my-site' --assets './public' --compatibility-date 2026-11-26");
  });
});

describe('defaultBuildCommand', () => {
  it('runs the build script with the lockfile\'s package manager', () => {
    const scripts = { scripts: { build: 'astro build' } };
    expect(defaultBuildCommand(files(['package.json', 'package-lock.json'], scripts))).toBe('npm run build');
    expect(defaultBuildCommand(files(['package.json', 'pnpm-lock.yaml'], scripts))).toBe('pnpm run build');
    expect(defaultBuildCommand(files(['package.json'], { ...scripts, packageManager: 'yarn@4.1.0' }))).toBe('yarn run build');
  });

  it('skips projects without a build script', () => {
    expect(defaultBuildCommand(files(['package.json'], { scripts: { deploy: 'wrangler deploy' } }))).toBeUndefined();
    expect(defaultBuildCommand(files(['index.html']))).toBeUndefined();
  });
});

describe('hasWranglerConfig', () => {
  it('finds any wrangler config format', () => {
    expect(hasWranglerConfig(files(['wrangler.jsonc']))).toBe(true);
    expect(hasWranglerConfig(files(['wrangler.toml']))).toBe(true);
    expect(hasWranglerConfig(files(['package.json']))).toBe(false);
  });
});

describe('OpenNext detection', () => {
  const files = (names: string[], packageJson?: Record<string, unknown>) => ({ names: new Set(names), packageJson });

  it('finds Next.js apps without a wrangler config', () => {
    expect(isNextProject(files(['package.json'], { dependencies: { next: '^16.0.0' } }))).toBe(true);
    expect(isNextProject(files(['package.json'], { devDependencies: { next: '16.0.0' } }))).toBe(true);
    expect(isNextProject(files(['package.json'], { dependencies: { astro: '^5.0.0' } }))).toBe(false);
    expect(isNextProject(files([]))).toBe(false);

    expect(needsOpenNext(files(['package.json'], { dependencies: { next: '^16.0.0' } }))).toBe(true);
    expect(needsOpenNext(files(['package.json', 'wrangler.jsonc'], { dependencies: { next: '^16.0.0' } }))).toBe(false);
  });

  it('renames the Worker in a wrangler.jsonc', () => {
    const config = '{\n  "$schema": "node_modules/wrangler/config-schema.json",\n  "name": "cv",\n  "main": ".open-next/worker.js",\n  "assets": { "binding": "ASSETS", "directory": ".open-next/assets" },\n  "services": [{ "binding": "WORKER_SELF_REFERENCE", "service": "cv" }]\n}';
    const renamed = setWranglerName(config, 'my-resume');
    expect(renamed).toContain('"name": "my-resume"');
    expect(renamed).toContain('"main": ".open-next/worker.js"');
    expect(renamed.match(/"name"/g)).toHaveLength(1);
    expect(renamed).toContain('"service": "my-resume"');
    expect(setWranglerName('{ "main": "x.js" }', 'y')).toBe('{ "main": "x.js" }');
  });
});

describe('OpenNext with pnpm', () => {
  const next = { dependencies: { next: '16.0.0' } };
  const pnpmProject: ProjectFiles = { names: new Set(['package.json', 'pnpm-lock.yaml', 'next.config.js']), packageJson: next };
  const npmProject: ProjectFiles = { names: new Set(['package.json', 'package-lock.json']), packageJson: next };

  it('approves the install scripts on pnpm 10 and newer', () => {
    const command = 'pnpm add @opennextjs/cloudflare@latest --allow-build=esbuild --allow-build=workerd';
    expect(openNextPreinstallCommand(pnpmProject, '10.34.9\n')).toBe(command);
    expect(openNextPreinstallCommand(pnpmProject, '12.28.0')).toBe(command);
  });

  it('installs nothing first for older pnpm, other package managers or an unknown version', () => {
    expect(openNextPreinstallCommand(pnpmProject, '9.15.9')).toBeUndefined();
    expect(openNextPreinstallCommand(pnpmProject, '')).toBeUndefined();
    expect(openNextPreinstallCommand(pnpmProject)).toBeUndefined();
    expect(openNextPreinstallCommand(npmProject, '12.28.0')).toBeUndefined();
  });

  it('finds the next.config file', () => {
    expect(hasNextConfig(pnpmProject)).toBe(true);
    expect(hasNextConfig(npmProject)).toBe(false);
  });
});

describe('isOpenNextProject', () => {
  const next = { dependencies: { next: '16.5.1' } };

  it('is a Next.js app with a wrangler config and the adapter or its config', () => {
    expect(isOpenNextProject({ names: new Set(['package.json', 'wrangler.jsonc', 'open-next.config.ts']), packageJson: next })).toBe(true);
    expect(isOpenNextProject({
      names: new Set(['package.json', 'wrangler.jsonc']),
      packageJson: { dependencies: { next: '16.5.1', '@opennextjs/cloudflare': '^1.20.20' } },
    })).toBe(true);
  });

  it('needs the wrangler config, the adapter and Next.js', () => {
    // A failed migrate can leave the dependency without a wrangler config: migrate runs again then.
    expect(isOpenNextProject({
      names: new Set(['package.json']),
      packageJson: { dependencies: { next: '16.5.1', '@opennextjs/cloudflare': '^1.20.20' } },
    })).toBe(false);
    expect(isOpenNextProject({ names: new Set(['package.json', 'wrangler.jsonc']), packageJson: next })).toBe(false);
    expect(isOpenNextProject({ names: new Set(['package.json', 'wrangler.jsonc', 'open-next.config.ts']), packageJson: {} })).toBe(false);
  });
});

describe('isUnverifiedEmailError', () => {
  it('spots the unverified email refusal', () => {
    expect(isUnverifiedEmailError('✘ [ERROR] A request to the Cloudflare API failed. Please verify your email address before continuing. [code: 10034]')).toBe(true);
    expect(isUnverifiedEmailError('Your e-mail address is not verified')).toBe(true);
    expect(isUnverifiedEmailError('You need to verify your email address to use Workers. For more information, read our documentation [code: 10034]')).toBe(true);
    expect(isUnverifiedEmailError('Unverified email')).toBe(true);
  });

  it('ignores other errors', () => {
    expect(isUnverifiedEmailError('The entry-point file at ".open-next/worker.js" was not found.')).toBe(false);
    expect(isUnverifiedEmailError('Authentication error [code: 10000]')).toBe(false);
  });
});

describe('disableCacheComponents', () => {
  it('turns off cacheComponents and partialPrefetching as create-next-app 16.5 writes them', () => {
    const config = `const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {},
};`;
    expect(disableCacheComponents(config)).toBe(`const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: false,
  partialPrefetching: false,
  turbopack: {},
};`);
  });

  it('leaves other configs alone', () => {
    const config = 'module.exports = { reactStrictMode: true, cacheComponents: false }';
    expect(disableCacheComponents(config)).toBe(config);
    expect(disableCacheComponents('const a = { myCacheComponents: true }')).toBe('const a = { myCacheComponents: true }');
  });
});
