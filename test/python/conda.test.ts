import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('conda resource integration tests', () => {
  const pluginPath = path.resolve('./src/index.ts');
  const directory = path.join(os.homedir(), 'miniforge3');

  it('Installs conda and manages environments', { timeout: 1_200_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'conda',
      autoActivateBase: false,
      environments: [{ name: 'codify-one', packages: ['python=3.13'] }],
    }], {
      validateApply: async () => {
        expect(await testSpawn('conda --version')).toMatchObject({ status: SpawnStatus.SUCCESS });

        // conda activate only works when the shell hook is in the startup file
        const { data: version } = await testSpawn('conda activate codify-one && python --version');
        expect(version).toContain('Python 3.13');

        // autoActivateBase: false, so a new shell isn't in base
        const { data: active } = await testSpawn('echo "active=[$CONDA_DEFAULT_ENV]"');
        expect(active).toContain('active=[]');
      },
      testModify: {
        modifiedConfigs: [{
          type: 'conda',
          autoActivateBase: true,
          environments: [
            { name: 'codify-one', packages: ['python=3.13', 'numpy>=2'] },
            { name: 'codify-two', packages: ['samtools'], channels: ['bioconda'] },
          ],
        }],
        validateModify: async () => {
          const { data: numpy } = await testSpawn('conda activate codify-one && python -c "import numpy; print(\'numpy\', numpy.__version__)"');
          expect(numpy).toMatch(/numpy [2-9]\./);

          const { data: samtools } = await testSpawn('conda activate codify-two && samtools --version');
          expect(samtools).toContain('samtools 1.');

          const { data: active } = await testSpawn('echo "active=[$CONDA_DEFAULT_ENV]"');
          expect(active).toContain('active=[base]');
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('conda --version')).toMatchObject({ status: SpawnStatus.ERROR });
        await expect(fs.stat(directory)).rejects.toThrow();

        const { data } = await testSpawn('cat ~/.bashrc ~/.bash_profile ~/.zshrc 2>/dev/null; true');
        expect(data).not.toContain('conda initialize');
      },
    });
  });
});
