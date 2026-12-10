import { describe, expect, it } from 'vitest';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';

// Launches a real (small, billed) EC2 instance. Needs an AWS profile that can manage EC2 in the region:
// AWS_EC2_TEST_PROFILE=dev AWS_EC2_TEST_REGION=us-east-1 npx vitest test/aws-cli/aws-ec2-instance.test.ts
const profile = process.env.AWS_EC2_TEST_PROFILE;
const region = process.env.AWS_EC2_TEST_REGION ?? 'us-east-1';

describe('aws-ec2-instance', () => {
  const pluginPath = path.resolve('./src/index.ts');
  const name = `codify-test-${Date.now()}`;
  const aws = `aws --profile ${profile} --region ${region}`;

  async function describeInstance() {
    const { data } = await testSpawn(`${aws} ec2 describe-instances --output json --filters Name=tag:Name,Values=${name} Name=instance-state-name,Values=pending,running,stopping,stopped --query 'Reservations[].Instances[]'`);
    return JSON.parse(data) as Array<{ InstanceType: string; State: { Name: string }; KeyName?: string }>;
  }

  it.skipIf(!profile)('Can launch, resize, stop and terminate an instance', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      { type: 'aws-cli' },
      { type: 'ssh-key', fileName: 'codify_ec2_test', keyType: 'ed25519', passphrase: '' },
      {
        type: 'aws-ec2-instance',
        instanceName: name,
        profile,
        region,
        instanceType: 't3.micro',
        image: 'ubuntu-24.04',
        sshPublicKey: '~/.ssh/codify_ec2_test.pub',
        sshAllowedCidrs: ['0.0.0.0/0'],
        userData: '#!/bin/bash\necho hello > /tmp/codify\n',
      },
    ], {
      validateApply: async () => {
        const [instance] = await describeInstance();
        expect(instance.State.Name).toBe('running');
        expect(instance.InstanceType).toBe('t3.micro');
        expect(instance.KeyName).toBe(`codify-${name}`);
      },
      testModify: {
        modifiedConfigs: [{
          type: 'aws-ec2-instance',
          instanceName: name,
          profile,
          region,
          instanceType: 't3.small',
          image: 'ubuntu-24.04',
          sshPublicKey: '~/.ssh/codify_ec2_test.pub',
          state: 'stopped',
        }],
        validateModify: async () => {
          const [instance] = await describeInstance();
          expect(instance.State.Name).toBe('stopped');
          expect(instance.InstanceType).toBe('t3.small');
        },
      },
      validateDestroy: async () => {
        expect(await describeInstance()).toEqual([]);

        const { data: groups } = await testSpawn(`${aws} ec2 describe-security-groups --output text --filters Name=group-name,Values=codify-${name} --query 'SecurityGroups[].GroupId'`);
        expect(groups.trim()).toBe('');

        const { data: keys } = await testSpawn(`${aws} ec2 describe-key-pairs --output text --filters Name=key-name,Values=codify-${name} --query 'KeyPairs[].KeyName'`);
        expect(keys.trim()).toBe('');
      },
    });
  });
});
