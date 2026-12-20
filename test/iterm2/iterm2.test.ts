import { SpawnStatus, Utils } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

import { profileGuid } from '../../src/resources/iterm2/iterm2-utils.js';

describe('iTerm2 integration tests', () => {
  const pluginPath = path.resolve('./src/index.ts');
  const profilesFile = '"$HOME/Library/Application Support/iTerm2/DynamicProfiles/codify.json"';
  const defaultGuid = 'defaults read com.googlecode.iterm2 "Default Bookmark Guid"';

  it.skipIf(!Utils.isMacOS())('Installs iTerm2 with profiles and a default profile', { timeout: 600_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'iterm2',
      profiles: [{ name: 'Codify Test', font: 'Menlo-Regular', fontSize: 14, optionKeyAsMeta: true, unlimitedScrollback: true }],
      defaultProfile: 'Codify Test',
    }], {
      validateApply: async () => {
        expect(await testSpawn('test -d /Applications/iTerm.app')).toMatchObject({ status: SpawnStatus.SUCCESS });
        const profiles = JSON.parse((await testSpawn(`cat ${profilesFile}`)).data);
        expect(profiles.Profiles).toHaveLength(1);
        expect(profiles.Profiles[0]).toMatchObject({
          Name: 'Codify Test',
          'Normal Font': 'Menlo-Regular 14',
          'Option Key Sends': 2,
          'Unlimited Scrollback': true,
        });
        expect((await testSpawn(defaultGuid)).data.trim()).toBe(profileGuid('Codify Test'));
      },
      testModify: {
        modifiedConfigs: [{
          type: 'iterm2',
          profiles: [
            { name: 'Codify Test', font: 'Menlo-Regular', fontSize: 16, optionKeyAsMeta: true, unlimitedScrollback: true },
            { name: 'Codify Projects', workingDirectory: '/tmp' },
          ],
          defaultProfile: 'Codify Projects',
        }],
        validateModify: async () => {
          const profiles = JSON.parse((await testSpawn(`cat ${profilesFile}`)).data);
          expect(profiles.Profiles.map((p: { Name: string }) => p.Name)).toEqual(['Codify Test', 'Codify Projects']);
          expect(profiles.Profiles[0]['Normal Font']).toBe('Menlo-Regular 16');
          expect(profiles.Profiles[1]).toMatchObject({ 'Custom Directory': 'Yes', 'Working Directory': '/tmp' });
          expect((await testSpawn(defaultGuid)).data.trim()).toBe(profileGuid('Codify Projects'));
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('test -d /Applications/iTerm.app')).toMatchObject({ status: SpawnStatus.ERROR });
        expect(await testSpawn(`test -f ${profilesFile}`)).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });
});
