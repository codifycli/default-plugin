import { describe, expect, it } from 'vitest';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { TestUtils } from '../test-utils.js';
import { SpawnStatus } from '@codifycli/plugin-core';
import { ResourceOperation } from '@codifycli/schemas';

// Fix for linux
describe('Aliases resource integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Can add aliases to shell rc', { timeout: 300000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      {
        type: 'aliases',
        aliases: [
          { alias: 'my-alias', value: 'ls -l' },
          { alias: 'my-alias2', value: 'pwd' }
        ]
      }
    ], {
      validatePlan: (plans) => {
        console.log(JSON.stringify(plans, null, 2))
      },
      validateApply: async () => {
        const { data: aliasOutput } = await testSpawn('alias')
        expect(aliasOutput).to.include('my-alias');
        expect(aliasOutput).to.include('ls -l');
        expect(aliasOutput).to.include('my-alias2');
        expect(aliasOutput).to.include('pwd');

        // Alias expansion only happens in an interactive shell.
        expect((await testSpawn(TestUtils.getInteractiveCommand('my-alias -a'))).data).to.include('src')
        expect((await testSpawn(TestUtils.getInteractiveCommand('my-alias2'))).data).to.include((await testSpawn('pwd')).data)
      },
      testModify: {
        modifiedConfigs: [{
          type: 'aliases',
          aliases: [
            { alias: 'my-alias', value: 'cd .' },
            { alias: 'my-alias2', value: 'cd ..' },
            { alias: 'my-alias3', value: 'cd ../..' }
          ]
        }],
        validateModify: async (plans) => {
          console.log('Modify plans', JSON.stringify(plans, null, 2));

          expect(plans[0]).toMatchObject({
            operation: ResourceOperation.MODIFY,
            parameters: expect.arrayContaining([
              expect.objectContaining({
                previousValue: [
                  { alias: 'my-alias', value: 'ls -l' },
                  { alias: 'my-alias2', value: 'pwd' }
                ],
                newValue: [
                  { alias: 'my-alias', value: 'cd .' },
                  { alias: 'my-alias2', value: 'cd ..' },
                  { alias: 'my-alias3', value: 'cd ../..' }
                ]
              })
            ])
          })

          const { data: aliasOutput } = await testSpawn('alias')
          expect(aliasOutput).to.include('my-alias');
          expect(aliasOutput).to.include('my-alias2');
          expect(aliasOutput).to.include('my-alias3')

          expect((await testSpawn('my-alias')).data).to.eq((await testSpawn('cd .')).data)
          expect((await testSpawn('my-alias2')).data).to.eq((await testSpawn('cd ..')).data)
          expect((await testSpawn('my-alias3')).data).to.eq((await testSpawn('cd ../..')).data)
        }
      },
      validateDestroy: async () => {
        const { data: aliasOutput } = await testSpawn('alias');
        expect(aliasOutput).to.not.include('my-alias');
        expect(aliasOutput).to.not.include('my-alias2');
        expect(aliasOutput).to.not.include('my-alias3');

        expect(await testSpawn('my-alias')).toMatchObject({ status: SpawnStatus.ERROR });
        expect(await testSpawn('my-alias2')).toMatchObject({ status: SpawnStatus.ERROR });
        expect(await testSpawn('my-alias3')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  })

  it('Picks up aliases already in the shell rc', { timeout: 300000 }, async () => {
    // Names the old parser didn't recognise (.., -) and a value in double quotes with single quotes inside
    fs.appendFileSync(TestUtils.getPrimaryShellRc(), [
      '',
      "alias ..='cd ..'",
      "alias -- -='cd -'",
      'alias codify-quote="echo \'hi\'"',
      'alias codify-change="git status -sb"',
      '',
    ].join('\n'));

    await PluginTester.fullTest(pluginPath, [
      {
        type: 'aliases',
        aliases: [
          { alias: '..', value: 'cd ..' },
          { alias: '-', value: 'cd -' },
          { alias: 'codify-quote', value: "echo 'hi'" },
          { alias: 'codify-change', value: 'git status' },
        ]
      }
    ], {
      validatePlan: (plans) => {
        // The existing aliases are found, only the changed value is planned
        expect(plans[0]).toMatchObject({
          operation: ResourceOperation.MODIFY,
          parameters: expect.arrayContaining([
            expect.objectContaining({
              name: 'aliases',
              previousValue: expect.arrayContaining([{ alias: 'codify-change', value: 'git status -sb' }]),
            })
          ])
        })
      },
      validateApply: async () => {
        const rc = fs.readFileSync(TestUtils.getPrimaryShellRc(), 'utf8');
        expect(rc).not.toContain('git status -sb');
        expect(rc.match(/alias codify-change=/g)).toHaveLength(1);
        expect(rc.match(/alias \.\.=/g)).toHaveLength(1);
      },
      validateDestroy: async () => {
        const rc = fs.readFileSync(TestUtils.getPrimaryShellRc(), 'utf8');
        expect(rc).not.toContain('codify-quote');
        expect(rc).not.toContain('codify-change');
        expect(rc).not.toMatch(/alias \.\.=/);
      },
    });
  })
})
