import { describe, expect, it } from 'vitest';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { PluginProcess } from '@codifycli/plugin-test/dist/plugin-process';
import { ResourceOperation } from '@codifycli/schemas';
import * as path from 'node:path';
import fs from 'node:fs/promises';
import * as os from 'node:os';
import { Utils } from '@codifycli/plugin-core';

describe('Vscode integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');

  // On macOS the code binary is inside the app bundle and not on PATH until a new shell is opened.
  const codeBin = Utils.isMacOS()
    ? '/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code'
    : 'code';

  const settingsFile = Utils.isMacOS()
    ? path.join(os.homedir(), 'Library', 'Application Support', 'Code', 'User', 'settings.json')
    : path.join(os.homedir(), '.config', 'Code', 'User', 'settings.json');

  it('Can install vscode', { timeout: 300000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'vscode',
      directory: '/Applications',
    }], {
      validateApply: async () => {
        if (Utils.isMacOS()) {
          const lstat = await fs.lstat('/Applications/Visual Studio Code.app');
          expect(lstat.isDirectory()).to.be.true;
        }
      },
      validateDestroy: async () => {
        if (Utils.isMacOS()) {
          expect(async () => await fs.lstat('/Applications/Visual Studio Code.app')).to.throw;
        }
      },
    });
  });

  it('Can manage extensions', { timeout: 300000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'vscode',
      extensions: ['ms-python.python'],
    }], {
      validateApply: async () => {
        const { data } = await testSpawn(`"${codeBin}" --list-extensions`);
        expect(data?.toLowerCase()).to.include('ms-python.python');
      },
      testModify: {
        modifiedConfigs: [{
          type: 'vscode',
          extensions: ['ms-python.python', 'eamodio.gitlens'],
        }],
        validateModify: async () => {
          const { data } = await testSpawn(`"${codeBin}" --list-extensions`);
          expect(data?.toLowerCase()).to.include('ms-python.python');
          expect(data?.toLowerCase()).to.include('eamodio.gitlens');
        },
      },
      validateDestroy: async () => {
        const { data } = await testSpawn(`"${codeBin}" --list-extensions`);
        expect(data?.toLowerCase()).not.to.include('eamodio.gitlens');
      },
    });
  });

  it('Can manage settings', { timeout: 300000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'vscode',
      settings: { 'editor.fontSize': 14, 'editor.formatOnSave': true },
    }], {
      validateApply: async () => {
        const { data } = await testSpawn(`cat "${settingsFile}"`);
        const content = JSON.parse(data!);
        expect(content['editor.fontSize']).to.equal(14);
        expect(content['editor.formatOnSave']).to.be.true;
      },
      testModify: {
        modifiedConfigs: [{
          type: 'vscode',
          settings: { 'editor.fontSize': 16, 'editor.formatOnSave': true },
        }],
        validateModify: async () => {
          const { data } = await testSpawn(`cat "${settingsFile}"`);
          const content = JSON.parse(data!);
          expect(content['editor.fontSize']).to.equal(16);
        },
      },
    });
  });

  it('Can manage extensions with vscode-extensions without touching other extensions', { timeout: 300000 }, async () => {
    const listExtensions = async () => (await testSpawn(`"${codeBin}" --list-extensions`)).data?.toLowerCase() ?? '';

    await PluginTester.fullTest(pluginPath, [
      { type: 'vscode' },
      { type: 'vscode-extensions', name: 'python', extensions: ['ms-python.python'] },
      { type: 'vscode-extensions', name: 'go', extensions: ['golang.go'] },
    ], {
      validateApply: async () => {
        const extensions = await listExtensions();
        expect(extensions).to.include('ms-python.python');
        expect(extensions).to.include('golang.go');

        // Installed outside of Codify: must survive the modify below
        await testSpawn(`"${codeBin}" --install-extension editorconfig.editorconfig --force`);
      },
      testModify: {
        // Only the changed list: the tester expects every planned config to be a modify
        modifiedConfigs: [
          { type: 'vscode-extensions', name: 'python', extensions: ['ms-python.python', 'charliermarsh.ruff'] },
        ],
        validateModify: async () => {
          const extensions = await listExtensions();
          expect(extensions).to.include('charliermarsh.ruff');
          expect(extensions).to.include('golang.go');
          expect(extensions).to.include('editorconfig.editorconfig');
        },
      },
      // Destroyed below: destroying vscode-extensions removes its extensions (a modify), which PluginTester.uninstall
      // doesn't accept
      skipUninstall: true,
    });

    const plugin = new PluginProcess(pluginPath);
    try {
      await plugin.initialize();
      for (const state of [
        { name: 'python', extensions: ['ms-python.python', 'charliermarsh.ruff'] },
        { name: 'go', extensions: ['golang.go'] },
      ]) {
        const { name, ...parameters } = state;
        const plan = await plugin.plan({ core: { type: 'vscode-extensions', name }, desired: undefined, isStateful: true, state: parameters });
        expect(plan.operation, JSON.stringify(plan, null, 2)).toBe(ResourceOperation.MODIFY);
        await plugin.apply({ planId: plan.planId });
      }
    } finally {
      plugin.kill();
    }

    const extensions = await listExtensions();
    expect(extensions).to.not.include('golang.go');
    expect(extensions).to.not.include('charliermarsh.ruff');
    expect(extensions).to.include('editorconfig.editorconfig');

    await PluginTester.uninstall(pluginPath, [{ type: 'vscode' }]);
  });
});
