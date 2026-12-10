/** Operating system images that can be picked by name. Each one resolves to its newest AMI through a public SSM parameter. */
export const IMAGE_NAMES = ['ubuntu-24.04', 'ubuntu-22.04', 'amazon-linux-2023', 'debian-12'] as const;
export type ImageName = typeof IMAGE_NAMES[number];

/** An image name from IMAGE_NAMES or an AMI id (ami-0abc...). */
export const IMAGE_REGEX = new RegExp(`^(?:${IMAGE_NAMES.map((n) => n.replaceAll('.', String.raw`\.`)).join('|')}|ami-[\\da-f]{8,17})$`);

/** Instance names: letters, digits, dots, dashes and underscores (they are also used in key pair and security group names). */
export const INSTANCE_NAME_REGEX = /^[\w.-]{1,64}$/;

export const CIDR_REGEX = /^(?:\d{1,3}\.){3}\d{1,3}\/\d{1,2}$/;

/** Tag put on everything Codify creates, so it only ever finds and removes its own instances, key pairs and groups. */
export const MANAGED_TAG = 'codify:managed';
export const IMAGE_TAG = 'codify:image';

export type Architecture = 'arm64' | 'x86_64';

/**
 * Graviton (ARM) instance types have a "g" right after the generation number: t4g, m7g, c6gn, r8gd. a1 is the first
 * generation Graviton. Everything else is x86_64.
 */
export function architectureOf(instanceType: string): Architecture {
  const family = instanceType.split('.')[0].toLowerCase();
  if (family === 'a1' || /^[a-z]+\d+g/.test(family)) {
    return 'arm64';
  }

  return 'x86_64';
}

/** The public SSM parameter that holds the newest AMI of an image, or null for an AMI id. */
export function imageSsmParameter(image: string, arch: Architecture): null | string {
  const debArch = arch === 'arm64' ? 'arm64' : 'amd64';
  switch (image) {
    case 'ubuntu-24.04': {
      return `/aws/service/canonical/ubuntu/server/24.04/stable/current/${debArch}/hvm/ebs-gp3/ami-id`;
    }

    case 'ubuntu-22.04': {
      return `/aws/service/canonical/ubuntu/server/22.04/stable/current/${debArch}/hvm/ebs-gp2/ami-id`;
    }

    case 'amazon-linux-2023': {
      return `/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-${arch}`;
    }

    case 'debian-12': {
      return `/aws/service/debian/release/12/latest/${debArch}`;
    }

    default: {
      return null;
    }
  }
}

/** The user to SSH in as. AMIs picked by id get no guess. */
export function sshUserOf(image: string): null | string {
  if (image.startsWith('ubuntu-')) return 'ubuntu';
  if (image === 'amazon-linux-2023') return 'ec2-user';
  if (image === 'debian-12') return 'admin';
  return null;
}

export function keyPairName(name: string): string {
  return `codify-${name}`;
}

export function securityGroupName(name: string): string {
  return `codify-${name}`;
}

/** The private key next to a public key (~/.ssh/id_ed25519.pub -> ~/.ssh/id_ed25519). */
export function privateKeyPath(publicKeyPath: string): string {
  return publicKeyPath.replace(/\.pub$/, '');
}

export function sshCommand(opts: { host: string; image: string; publicKeyPath?: string }): string {
  const user = sshUserOf(opts.image) ?? '<user>';
  const identity = opts.publicKeyPath ? `-i ${privateKeyPath(opts.publicKeyPath)} ` : '';
  return `ssh ${identity}${user}@${opts.host}`;
}

export interface Ec2Instance {
  instanceId: string;
  instanceType: string;
  state: string;
  publicIp?: string;
  publicDns?: string;
  keyName?: string;
  securityGroupIds: string[];
  tags: Record<string, string>;
}

/**
 * Reads `aws ec2 describe-instances` JSON. Terminated and shutting-down instances are left out; when several match,
 * the newest launch wins.
 */
export function parseInstances(json: string): Ec2Instance[] {
  const parsed = JSON.parse(json) as {
    Reservations?: Array<{
      Instances?: Array<{
        InstanceId: string;
        InstanceType: string;
        KeyName?: string;
        LaunchTime?: string;
        PublicDnsName?: string;
        PublicIpAddress?: string;
        SecurityGroups?: Array<{ GroupId: string }>;
        State?: { Name: string };
        Tags?: Array<{ Key: string; Value: string }>;
      }>;
    }>;
  };

  return (parsed.Reservations ?? [])
    .flatMap((r) => r.Instances ?? [])
    .filter((i) => i.State?.Name !== 'terminated' && i.State?.Name !== 'shutting-down')
    .sort((a, b) => (b.LaunchTime ?? '').localeCompare(a.LaunchTime ?? ''))
    .map((i) => ({
      instanceId: i.InstanceId,
      instanceType: i.InstanceType,
      state: i.State?.Name ?? 'unknown',
      publicIp: i.PublicIpAddress || undefined,
      publicDns: i.PublicDnsName || undefined,
      keyName: i.KeyName,
      securityGroupIds: (i.SecurityGroups ?? []).map((g) => g.GroupId),
      tags: Object.fromEntries((i.Tags ?? []).map((t) => [t.Key, t.Value])),
    }));
}

/** The state to show in the plan: an instance that is starting counts as running, one that is stopping as stopped. */
export function normalizeState(state: string): 'running' | 'stopped' {
  return state === 'stopped' || state === 'stopping' ? 'stopped' : 'running';
}
