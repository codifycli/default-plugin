import { describe, expect, it } from 'vitest';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import * as fs from 'node:fs/promises';
import os from 'node:os';

describe('Aws profile tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Can add a aws-cli profile', { timeout: 300000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      { type: 'aws-cli' },
      {
        type: 'aws-profile',
        awsAccessKeyId: 'keyId',
        awsSecretAccessKey: 'secretAccessKey',
        region: 'us-west-2',
        output: 'json'
      }
    ], {
      skipUninstall: true,
      validateApply: async () => {
        await validateProfile({
          name: 'default',
          region: 'us-west-2',
          output: 'json',
          accessKeyId: 'keyId',
          secretAccessKey: 'secretAccessKey'
        })
      }
    });
  })

  it('Always defaults output to json + can modify a previous profile', { timeout: 300000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      {
        type: 'aws-profile',
        profile: 'default',
        output: 'text',
        awsAccessKeyId: 'keyId2',
        awsSecretAccessKey: 'secretAccessKey2',
        region: 'us-east-2',
      },
      {
        type: 'aws-profile',
        profile: 'codify2',
        region: 'us-east-1',
        awsAccessKeyId: 'keyId',
        awsSecretAccessKey: 'secretAccessKey',
      }
    ], {
      skipUninstall: true,
      validateApply: async () => {
        await validateProfile({
          name: 'default',
          region: 'us-east-2',
          output: 'text',
          accessKeyId: 'keyId2',
          secretAccessKey: 'secretAccessKey2'
        })
        await validateProfile({
          name: 'codify2',
          region: 'us-east-1',
          output: 'json',
          accessKeyId: 'keyId',
          secretAccessKey: 'secretAccessKey'
        })
      }
    });
  })

  it('Supports csv files + can be destroyed', { timeout: 300000 }, async () => {
    const csvFilePath = path.resolve('csv_credentials');
    await fs.writeFile(
      csvFilePath,
`Access key ID,Secret access key
AKIA,zhKpjk
`, 'utf-8');

    await PluginTester.fullTest(pluginPath, [
      {
        type: 'aws-profile',
        profile: 'codify3',
        region: 'us-east-1',
        csvCredentials: csvFilePath,
      }
    ], {
      validateApply: async () => {
        await validateProfile({
          name: 'codify3',
          region: 'us-east-1',
          output: 'json',
          accessKeyId: 'AKIA',
          secretAccessKey: 'zhKpjk'
        })
      },
      validateDestroy: async () => {
        const { data: profiles } = await testSpawn('aws configure list-profiles')
        expect(profiles).to.not.include('codify3');
      }
    });
  })

  it('Can add, modify and destroy an SSO profile', { timeout: 300000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      { type: 'aws-cli' },
      {
        type: 'aws-profile',
        profile: 'codify-sso',
        sso: {
          startUrl: 'https://codify-test.awsapps.com/start',
          region: 'us-east-1',
          accountId: '111122223333',
          roleName: 'ReadOnlyAccess',
        },
        region: 'eu-west-1',
      }
    ], {
      validateApply: async () => {
        const { data: profiles } = await testSpawn('aws configure list-profiles');
        expect(profiles).to.include('codify-sso');

        const { data: session } = await testSpawn('aws configure get sso_session --profile codify-sso');
        expect(session).to.equal('codify-sso');
        const { data: role } = await testSpawn('aws configure get sso_role_name --profile codify-sso');
        expect(role).to.equal('ReadOnlyAccess');
        const { data: region } = await testSpawn('aws configure get region --profile codify-sso');
        expect(region).to.equal('eu-west-1');

        const config = await fs.readFile(path.join(os.homedir(), '.aws', 'config'), 'utf8');
        expect(config).to.include('[sso-session codify-sso]');
        expect(config).to.include('sso_start_url = https://codify-test.awsapps.com/start');
      },
      testModify: {
        modifiedConfigs: [{
          type: 'aws-profile',
          profile: 'codify-sso',
          sso: {
            startUrl: 'https://codify-test.awsapps.com/start',
            region: 'us-east-1',
            accountId: '111122223333',
            roleName: 'AdministratorAccess',
          },
          region: 'eu-west-1',
        }],
        validateModify: async () => {
          const { data: role } = await testSpawn('aws configure get sso_role_name --profile codify-sso');
          expect(role).to.equal('AdministratorAccess');
        },
      },
      validateDestroy: async () => {
        const config = await fs.readFile(path.join(os.homedir(), '.aws', 'config'), 'utf8');
        expect(config).to.not.include('codify-sso');
      }
    });
  })

  it('Destroying a profile keeps the other profiles', { timeout: 300000 }, async () => {
    // The SSO test above uninstalls aws-cli when it destroys, so install it again here.
    await PluginTester.fullTest(pluginPath, [
      { type: 'aws-cli' },
      { type: 'aws-profile', profile: 'codify-keep', region: 'us-east-1', awsAccessKeyId: 'keep', awsSecretAccessKey: 'keep' },
    ], { skipUninstall: true });

    await PluginTester.fullTest(pluginPath, [
      { type: 'aws-profile', profile: 'codify-remove', region: 'us-east-1', awsAccessKeyId: 'remove', awsSecretAccessKey: 'remove' },
    ], {
      validateDestroy: async () => {
        const { data: profiles } = await testSpawn('aws configure list-profiles');
        expect(profiles).to.include('codify-keep');
        expect(profiles).to.not.include('codify-remove');

        const { data: key } = await testSpawn('aws configure get aws_access_key_id --profile codify-keep');
        expect(key).to.equal('keep');
      }
    });
  })

  async function validateProfile(profile: {
    name: string;
    region: string;
    output: string;
    accessKeyId: string;
    secretAccessKey: string;
  }) {
    const { data: profiles } = await testSpawn('aws configure list-profiles')
    expect(profiles).to.include(profile.name);

    const { data: region } = await testSpawn(`aws configure get region --profile ${profile.name}`);
    expect(region).to.equal(profile.region);

    const { data: output } = await testSpawn(`aws configure get output --profile ${profile.name}`);
    expect(output).to.equal(profile.output);

    const { data: accessKeyId } = await testSpawn(`aws configure get aws_access_key_id --profile ${profile.name}`);
    expect(accessKeyId).to.equal(profile.accessKeyId);

    const { data: secretAccessKey } = await testSpawn(`aws configure get aws_secret_access_key --profile ${profile.name}`);
    expect(secretAccessKey).to.equal(profile.secretAccessKey);
  }

})
