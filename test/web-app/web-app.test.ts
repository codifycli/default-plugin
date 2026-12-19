import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { SpawnStatus } from '@codifycli/plugin-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const pluginPath = path.resolve('./src/index.ts');
const projectsDir = path.join(os.homedir(), 'web-app-tests');

describe('web-app integration tests', () => {
  afterAll(() => {
    fs.rmSync(projectsDir, { recursive: true, force: true });
  });

  it('Creates a Next.js app and installs its packages', { timeout: 600000 }, async () => {
    const dir = path.join(projectsDir, 'my-next-app');
    await PluginTester.fullTest(pluginPath, [
      { type: 'nvm', nodeVersions: ['lts'], global: 'lts' },
      { type: 'web-app', framework: 'next', directory: dir },
      { type: 'project-install', directory: dir, dependsOn: ['web-app'] },
    ], {
      skipUninstall: true,
      skipImport: true,
      validateApply: async () => {
        const packageJson = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
        expect(packageJson.name).toBe('my-next-app');
        expect(packageJson.dependencies.next).toBeDefined();
        expect(fs.existsSync(path.join(dir, 'app'))).toBe(true);
        expect(fs.existsSync(path.join(dir, '.git'))).toBe(false);
        expect((await testSpawn(`cd ${dir} && npx next --version`)).status).toBe(SpawnStatus.SUCCESS);
      },
    });

    // The app is the user's: destroy leaves it.
    expect(fs.existsSync(path.join(dir, 'package.json'))).toBe(true);
  });

  it('Creates a React app with Vite that builds to dist', { timeout: 600000 }, async () => {
    const dir = path.join(projectsDir, 'my-react-app');
    await PluginTester.fullTest(pluginPath, [
      { type: 'nvm', nodeVersions: ['lts'], global: 'lts' },
      { type: 'web-app', framework: 'react', directory: dir },
      { type: 'project-install', directory: dir, dependsOn: ['web-app'] },
    ], {
      skipUninstall: true,
      skipImport: true,
      validateApply: async () => {
        const packageJson = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
        expect(packageJson.dependencies.react).toBeDefined();
        expect(packageJson.devDependencies.vite).toBeDefined();
        expect((await testSpawn(`cd ${dir} && npm run build`)).status).toBe(SpawnStatus.SUCCESS);
        expect(fs.existsSync(path.join(dir, 'dist', 'index.html'))).toBe(true);
      },
    });
  });

  it('Leaves a folder that already exists alone', { timeout: 300000 }, async () => {
    const dir = path.join(projectsDir, 'existing');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), '<h1>mine</h1>');

    await PluginTester.fullTest(pluginPath, [
      { type: 'web-app', framework: 'react', directory: dir },
    ], {
      skipUninstall: true,
      skipImport: true,
      validateApply: () => {
        expect(fs.readdirSync(dir)).toEqual(['index.html']);
      },
    });
  });
});
