import { describe, expect, it } from 'vitest';

import {
  IMAGE_REGEX,
  architectureOf,
  imageSsmParameter,
  normalizeState,
  parseInstances,
  sshCommand,
  sshUserOf,
} from './ec2-utils.js';

describe('ec2 utils', () => {
  it('detects Graviton instance types', () => {
    expect(architectureOf('t4g.micro')).toBe('arm64');
    expect(architectureOf('m7g.large')).toBe('arm64');
    expect(architectureOf('c6gn.xlarge')).toBe('arm64');
    expect(architectureOf('r8gd.2xlarge')).toBe('arm64');
    expect(architectureOf('a1.medium')).toBe('arm64');
    expect(architectureOf('t3.micro')).toBe('x86_64');
    expect(architectureOf('c7i.xlarge')).toBe('x86_64');
    expect(architectureOf('m5a.large')).toBe('x86_64');
    expect(architectureOf('g5.xlarge')).toBe('x86_64');
  });

  it('accepts image names and AMI ids', () => {
    expect(IMAGE_REGEX.test('ubuntu-24.04')).toBe(true);
    expect(IMAGE_REGEX.test('amazon-linux-2023')).toBe(true);
    expect(IMAGE_REGEX.test('ami-0abcdef1234567890')).toBe(true);
    expect(IMAGE_REGEX.test('ubuntu-24x04')).toBe(false);
    expect(IMAGE_REGEX.test('windows')).toBe(false);
  });

  it('maps images to SSM parameters', () => {
    expect(imageSsmParameter('ubuntu-24.04', 'arm64')).toBe('/aws/service/canonical/ubuntu/server/24.04/stable/current/arm64/hvm/ebs-gp3/ami-id');
    expect(imageSsmParameter('amazon-linux-2023', 'x86_64')).toBe('/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-x86_64');
    expect(imageSsmParameter('debian-12', 'x86_64')).toBe('/aws/service/debian/release/12/latest/amd64');
    expect(imageSsmParameter('ami-0abcdef1234567890', 'x86_64')).toBeNull();
  });

  it('builds the ssh command', () => {
    expect(sshUserOf('debian-12')).toBe('admin');
    expect(sshCommand({ host: '1.2.3.4', image: 'ubuntu-24.04', publicKeyPath: '~/.ssh/id_ed25519.pub' }))
      .toBe('ssh -i ~/.ssh/id_ed25519 ubuntu@1.2.3.4');
    expect(sshCommand({ host: 'h', image: 'ami-0abcdef1234567890' })).toBe('ssh <user>@h');
  });

  it('parses describe-instances output', () => {
    const json = JSON.stringify({
      Reservations: [
        { Instances: [{ InstanceId: 'i-old', InstanceType: 't3.micro', LaunchTime: '2026-01-01T00:00:00Z', State: { Name: 'stopped' }, Tags: [{ Key: 'Name', Value: 'box' }] }] },
        { Instances: [{ InstanceId: 'i-gone', InstanceType: 't3.micro', LaunchTime: '2026-06-01T00:00:00Z', State: { Name: 'terminated' } }] },
        {
          Instances: [{
            InstanceId: 'i-new',
            InstanceType: 't3.small',
            LaunchTime: '2026-03-01T00:00:00Z',
            PublicDnsName: '',
            PublicIpAddress: '1.2.3.4',
            SecurityGroups: [{ GroupId: 'sg-1' }],
            State: { Name: 'running' },
            Tags: [{ Key: 'codify:image', Value: 'debian-12' }],
          }],
        },
      ],
    });

    const instances = parseInstances(json);
    expect(instances.map((i) => i.instanceId)).toEqual(['i-new', 'i-old']);
    expect(instances[0]).toMatchObject({ publicIp: '1.2.3.4', publicDns: undefined, securityGroupIds: ['sg-1'], tags: { 'codify:image': 'debian-12' } });
    expect(parseInstances('{}')).toEqual([]);
  });

  it('normalizes states', () => {
    expect(normalizeState('pending')).toBe('running');
    expect(normalizeState('stopping')).toBe('stopped');
  });
});
