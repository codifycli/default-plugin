import { TestUtils } from '@codifycli/plugin-test';
import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, afterAll } from 'vitest';

let startupRcFile: string;

const pluginPath = path.resolve('./src/index.ts');

beforeAll(async () => {
  // Windows has no shell rc file to save (the Windows tests don't edit PowerShell profiles)
  if (process.platform === 'win32') {
    return;
  }

  if (fs.existsSync(TestUtils.getPrimaryShellRc())) {
    startupRcFile = fs.readFileSync(TestUtils.getPrimaryShellRc(), 'utf8');
  }

  if (TestUtils.isMacOS()) {
    await TestUtils.ensureXcodeInstalledOnMacOs(pluginPath)
    await TestUtils.ensureHomebrewInstalledOnMacOs(pluginPath)
  }
}, 500_000)

afterAll(() => {
  if (startupRcFile && startupRcFile.length > 0) {
    fs.writeFileSync(TestUtils.getPrimaryShellRc(), startupRcFile, 'utf-8');
  }
})
