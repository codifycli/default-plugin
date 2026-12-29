import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  getPty,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { shellArg, shellArgs } from '../../../utils/shell-escape.js';
import { suggestLines } from '../../../utils/suggest-lines.js';
import { untildify } from '../../../utils/untildify.js';
import {
  CIDR_REGEX,
  Ec2Instance,
  IMAGE_NAMES,
  IMAGE_REGEX,
  IMAGE_TAG,
  INSTANCE_NAME_REGEX,
  MANAGED_TAG,
  architectureOf,
  imageSsmParameter,
  keyPairName,
  normalizeState,
  parseInstances,
  securityGroupName,
  sshCommand,
} from './ec2-utils.js';

export const schema = z.object({
  instanceName: z.string()
    .regex(INSTANCE_NAME_REGEX, 'Use up to 64 letters, digits, dots, dashes or underscores')
    .describe('Name of the instance (its Name tag), e.g. "build-box". Codify finds the instance by this name, so keep it unique per region. Also names the key pair and security group Codify creates (codify-<instanceName>).'),
  profile: z.string().optional().describe('AWS CLI profile to use, e.g. "dev". Defaults to the default profile (or AWS_PROFILE).'),
  region: z.string().optional().describe('Region to launch in, e.g. "us-east-1". Defaults to the region of the profile.'),
  instanceType: z.string().default('t3.micro').describe('Instance type, e.g. t3.micro, t4g.small (ARM) or c7i.xlarge. Changing it stops the instance, resizes it and starts it again. Defaults to t3.micro.'),
  image: z.string()
    .regex(IMAGE_REGEX, `Use one of ${IMAGE_NAMES.join(', ')} or an AMI id (ami-...)`)
    .default('ubuntu-24.04')
    .describe(`Operating system: ${IMAGE_NAMES.join(', ')}, or an AMI id (ami-0abc...). Named images use the newest AMI for the region and the instance type's architecture. Changing it replaces the instance. Defaults to ubuntu-24.04.`),
  sshPublicKey: z.string().optional().describe('Path to an SSH public key to log in with, e.g. ~/.ssh/id_ed25519.pub. Codify uploads it as the key pair "codify-<instanceName>". Use keyName instead to pick a key pair that is already in AWS.'),
  keyName: z.string().optional().describe('Name of an existing EC2 key pair to log in with. Used instead of sshPublicKey.'),
  sshAllowedCidrs: z.array(
    z.string().regex(CIDR_REGEX, 'Use an IPv4 CIDR, e.g. 203.0.113.4/32').describe('An IPv4 range, e.g. 203.0.113.4/32.')
  ).optional().describe('IP ranges allowed to SSH in, written to the security group "codify-<instanceName>" that Codify creates. Defaults to your current public IP. Ignored when securityGroupIds is set.'),
  securityGroupIds: z.array(z.string().describe('A security group id, e.g. sg-0abc1234.'))
    .optional()
    .describe('Existing security groups to attach instead of the one Codify creates.'),
  userData: z.string().optional().describe('A script that runs as root the first time the instance boots (EC2 user data), e.g. "#!/bin/bash\\napt-get update && apt-get install -y docker.io". Output goes to /var/log/cloud-init-output.log on the instance.'),
  diskSizeGb: z.number().int().min(1).optional().describe('Size of the root disk in GB, e.g. 30. Defaults to the size of the image (usually 8).'),
  state: z.enum(['running', 'stopped']).default('running').describe('Whether the instance should be running or stopped. A stopped instance keeps its disk and costs only the storage. Defaults to running.'),
})
  .refine((c) => !(c.keyName && c.sshPublicKey), { message: 'Use either sshPublicKey or keyName, not both.' })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/aws-cli/ec2-instance/README.md' })
  .describe('Launches an AWS EC2 instance (a virtual server) with the AWS CLI: Ubuntu, Debian or Amazon Linux, an SSH key, a security group that lets you SSH in and a startup script. Can start, stop and resize it. sshPublicKey and keyName cannot be combined.');

export type Ec2InstanceConfig = z.infer<typeof schema>;

const defaultConfig: Partial<Ec2InstanceConfig> = {
  instanceName: '<Replace me here!>',
  instanceType: 't3.micro',
  image: 'ubuntu-24.04',
  sshPublicKey: '~/.ssh/id_ed25519.pub',
}

const exampleScriptBox: ExampleConfig = {
  title: 'A box that runs a script on first boot',
  description: 'Launch a small Ubuntu server you can SSH into with your own key, and install Docker on it as soon as it boots.',
  configs: [{
    type: 'aws-ec2-instance',
    instanceName: 'build-box',
    region: 'us-east-1',
    instanceType: 't3.small',
    image: 'ubuntu-24.04',
    sshPublicKey: '~/.ssh/id_ed25519.pub',
    diskSizeGb: 30,
    userData: '#!/bin/bash\napt-get update\napt-get install -y docker.io\nusermod -aG docker ubuntu\n',
  }]
}

const exampleFullSetup: ExampleConfig = {
  title: 'AWS CLI, SSH key and an ARM server',
  description: 'Install the AWS CLI, sign in with SSO, create an SSH key and launch a Graviton (ARM) instance with Amazon Linux.',
  configs: [
    { type: 'aws-cli' },
    {
      type: 'aws-profile',
      profile: 'dev',
      sso: {
        startUrl: 'https://my-company.awsapps.com/start',
        region: 'us-east-1',
        accountId: '<Replace me here!>',
        roleName: 'AdministratorAccess',
      },
      region: 'us-east-1',
    },
    { type: 'ssh-key', keyType: 'ed25519', passphrase: '' },
    {
      type: 'aws-ec2-instance',
      instanceName: 'arm-runner',
      profile: 'dev',
      instanceType: 't4g.medium',
      image: 'amazon-linux-2023',
      sshPublicKey: '~/.ssh/id_ed25519.pub',
    },
  ]
}

const IN_USE_STATES = 'pending,running,stopping,stopped';

export class Ec2InstanceResource extends Resource<Ec2InstanceConfig> {

  getSettings(): ResourceSettings<Ec2InstanceConfig> {
    return {
      id: 'aws-ec2-instance',
      operatingSystems: [OS.Darwin, OS.Linux],
      requires: ['aws-cli'],
      dependencies: ['aws-cli', 'aws-profile', 'ssh-key'],
      schema,
      parameterSettings: {
        instanceType: { default: 't3.micro', canModify: true, primary: true },
        image: { default: 'ubuntu-24.04', primary: true },
        state: { default: 'running', canModify: true },
        sshPublicKey: { type: 'file', setting: true, primary: true },
        userData: { setting: true, primary: true },
        // Read from the config, not from AWS: they are used to find or launch the instance
        profile: { setting: true, suggest: (query) => suggestLines('aws configure list-profiles', query) },
        region: { setting: true },
        keyName: { setting: true },
        sshAllowedCidrs: { setting: true },
        securityGroupIds: { setting: true },
        diskSizeGb: { setting: true },
      },
      allowMultiple: {
        identifyingParameters: ['instanceName'],
        findAllParameters: async () => {
          const $ = getPty();
          if ((await $.spawnSafe('which aws')).status === SpawnStatus.ERROR) {
            return [];
          }

          const { data, status } = await $.spawnSafe(`aws ec2 describe-instances --output json --filters ${shellArgs([
            `Name=tag:${MANAGED_TAG},Values=true`,
            `Name=instance-state-name,Values=${IN_USE_STATES}`,
          ])}`);
          if (status === SpawnStatus.ERROR) {
            return [];
          }

          return parseInstances(data)
            .map((i) => i.tags.Name)
            .filter(Boolean)
            .map((instanceName) => ({ instanceName }));
        },
      },
      registry: {
        category: ResourceCategory.CLOUD_INFRASTRUCTURE,
        keywords: ['aws', 'amazon', 'ec2', 'vm', 'virtual-machine', 'server', 'cloud', 'ssh', 'remote', 'user-data'],
        homepage: 'https://aws.amazon.com/ec2/',
        defaultConfig,
        exampleConfigs: {
          example1: exampleScriptBox,
          example2: exampleFullSetup,
        },
      },
    };
  }

  override async refresh(parameters: Partial<Ec2InstanceConfig>): Promise<Partial<Ec2InstanceConfig> | null> {
    const $ = getPty();
    if ((await $.spawnSafe('which aws')).status === SpawnStatus.ERROR) {
      return null;
    }

    // No credentials yet (the profile is set up in the same apply) reads as "no instance". create() checks again.
    const instance = await this.findInstance(parameters, false).catch(() => null);
    if (!instance) {
      return null;
    }

    return {
      ...parameters,
      instanceName: parameters.instanceName,
      instanceType: instance.instanceType,
      image: instance.tags[IMAGE_TAG] ?? parameters.image,
      state: normalizeState(instance.state),
    };
  }

  override async create(plan: CreatePlan<Ec2InstanceConfig>): Promise<void> {
    const config = plan.desiredConfig;
    const $ = getPty();

    if (await this.findInstance(config, true)) {
      throw new Error(`An EC2 instance named "${config.instanceName}" already exists in this region. Pick another name or import it.`);
    }

    const imageId = await this.resolveImage(config);
    const keyName = config.keyName ?? (config.sshPublicKey ? await this.ensureKeyPair(config) : undefined);
    const securityGroupIds = config.securityGroupIds ?? [await this.ensureSecurityGroup(config)];

    const tags = [
      { Key: 'Name', Value: config.instanceName },
      { Key: MANAGED_TAG, Value: 'true' },
      { Key: IMAGE_TAG, Value: config.image },
    ];

    const args = [
      'ec2 run-instances',
      `--image-id ${shellArg(imageId)}`,
      `--instance-type ${shellArg(config.instanceType)}`,
      '--count 1',
      `--security-group-ids ${shellArgs(securityGroupIds)}`,
      `--tag-specifications ${shellArg(JSON.stringify([
        { ResourceType: 'instance', Tags: tags },
        { ResourceType: 'volume', Tags: tags.filter((t) => t.Key !== IMAGE_TAG) },
      ]))}`,
      `--metadata-options ${shellArg(JSON.stringify({ HttpTokens: 'required', HttpEndpoint: 'enabled' }))}`,
      '--query Instances[0].InstanceId',
      '--output text',
    ];

    if (keyName) {
      args.push(`--key-name ${shellArg(keyName)}`);
    }

    if (config.diskSizeGb) {
      const { data: rootDevice } = await $.spawn(`${this.aws(config)} ec2 describe-images --image-ids ${shellArg(imageId)} --query Images[0].RootDeviceName --output text`, { interactive: true });
      args.push(`--block-device-mappings ${shellArg(JSON.stringify([
        { DeviceName: rootDevice.trim(), Ebs: { VolumeSize: config.diskSizeGb, VolumeType: 'gp3', DeleteOnTermination: true } },
      ]))}`);
    }

    let tmpDir: string | undefined;
    if (config.userData) {
      tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-ec2-'));
      const userDataPath = path.join(tmpDir, 'user-data.sh');
      await fs.writeFile(userDataPath, config.userData, 'utf8');
      // The CLI base64 encodes user data read from a file
      args.push(`--user-data ${shellArg(`file://${userDataPath}`)}`);
    }

    try {
      const { data } = await $.spawn(`${this.aws(config)} ${args.join(' ')}`, { interactive: true });
      const instanceId = data.trim();

      await this.wait(config, 'instance-running', instanceId);
      if (config.state === 'stopped') {
        await this.stop(config, instanceId);
        return;
      }

      const instance = await this.findInstance(config, true);
      const host = instance?.publicDns ?? instance?.publicIp;
      if (host) {
        Utils.log(`EC2 instance "${config.instanceName}" (${instanceId}) is running. Connect with: ${sshCommand({ host, image: config.image, publicKeyPath: config.sshPublicKey })}`);
      } else {
        Utils.log(`EC2 instance "${config.instanceName}" (${instanceId}) is running but has no public address. Its subnet doesn't assign public IPs.`);
      }

      if (config.userData) {
        Utils.log('The user data script runs in the background on first boot. Its output is in /var/log/cloud-init-output.log on the instance.');
      }
    } finally {
      if (tmpDir) {
        await fs.rm(tmpDir, { recursive: true, force: true });
      }
    }
  }

  override async modify(pc: ParameterChange<Ec2InstanceConfig>, plan: ModifyPlan<Ec2InstanceConfig>): Promise<void> {
    const config = plan.desiredConfig;
    const instance = await this.findInstance(config, true);
    if (!instance) {
      throw new Error(`EC2 instance "${config.instanceName}" was not found.`);
    }

    if (pc.name === 'instanceType') {
      if (architectureOf(pc.newValue) !== architectureOf(instance.instanceType)) {
        throw new Error(`Can't change ${instance.instanceType} to ${pc.newValue}: one is ARM and the other x86. Change the name to launch a new instance instead.`);
      }

      if (normalizeState(instance.state) === 'running') {
        await this.stop(config, instance.instanceId);
      }

      const $ = getPty();
      await $.spawn(`${this.aws(config)} ec2 modify-instance-attribute --instance-id ${shellArg(instance.instanceId)} --instance-type ${shellArg(JSON.stringify({ Value: pc.newValue }))}`, { interactive: true });

      if (config.state === 'running') {
        await this.start(config, instance.instanceId);
      }

      return;
    }

    if (pc.name === 'state') {
      const current = normalizeState(instance.state);
      if (config.state === current) {
        return;
      }

      await (config.state === 'running'
        ? this.start(config, instance.instanceId)
        : this.stop(config, instance.instanceId));
    }
  }

  override async destroy(plan: DestroyPlan<Ec2InstanceConfig>): Promise<void> {
    const config = plan.currentConfig;
    const $ = getPty();

    const instance = await this.findInstance(config, true);
    if (instance) {
      await $.spawn(`${this.aws(config)} ec2 terminate-instances --instance-ids ${shellArg(instance.instanceId)}`, { interactive: true });
      await this.wait(config, 'instance-terminated', instance.instanceId);
    }

    // Only remove the key pair and security group Codify created for this instance
    const groupId = await this.findManagedSecurityGroup(config);
    if (groupId) {
      await $.spawn(`${this.aws(config)} ec2 delete-security-group --group-id ${shellArg(groupId)}`, { interactive: true });
    }

    if (await this.managedKeyPairExists(config)) {
      await $.spawn(`${this.aws(config)} ec2 delete-key-pair --key-name ${shellArg(keyPairName(config.instanceName))}`, { interactive: true });
    }
  }

  /** `aws` with the profile and region of the config. */
  private aws(config: Partial<Ec2InstanceConfig>): string {
    const args = ['aws'];
    if (config.profile) args.push(`--profile ${shellArg(config.profile)}`);
    if (config.region) args.push(`--region ${shellArg(config.region)}`);
    return args.join(' ');
  }

  private async findInstance(config: Partial<Ec2InstanceConfig>, interactive: boolean): Promise<Ec2Instance | null> {
    const $ = getPty();
    const { data, status } = await $.spawnSafe(`${this.aws(config)} ec2 describe-instances --output json --filters ${shellArgs([
      `Name=tag:Name,Values=${config.instanceName}`,
      `Name=instance-state-name,Values=${IN_USE_STATES}`,
    ])}`, { interactive });

    if (status === SpawnStatus.ERROR) {
      throw new Error(`Unable to list EC2 instances: ${data}`);
    }

    return parseInstances(data)[0] ?? null;
  }

  private async resolveImage(config: Ec2InstanceConfig): Promise<string> {
    const parameter = imageSsmParameter(config.image, architectureOf(config.instanceType));
    if (!parameter) {
      return config.image;
    }

    const $ = getPty();
    const { data } = await $.spawn(`${this.aws(config)} ssm get-parameter --name ${shellArg(parameter)} --query Parameter.Value --output text`, { interactive: true });
    return data.trim();
  }

  private async ensureKeyPair(config: Ec2InstanceConfig): Promise<string> {
    const name = keyPairName(config.instanceName);
    if (await this.managedKeyPairExists(config)) {
      return name;
    }

    const publicKeyPath = untildify(config.sshPublicKey!);
    if (!(await fs.stat(publicKeyPath).catch(() => null))) {
      throw new Error(`SSH public key ${publicKeyPath} doesn't exist. Create one with the ssh-key resource or ssh-keygen.`);
    }

    const $ = getPty();
    await $.spawn(`${this.aws(config)} ec2 import-key-pair --key-name ${shellArg(name)} --public-key-material ${shellArg(`fileb://${publicKeyPath}`)} --tag-specifications ${shellArg(JSON.stringify([
      { ResourceType: 'key-pair', Tags: [{ Key: MANAGED_TAG, Value: 'true' }] },
    ]))}`, { interactive: true });
    Utils.log(`Uploaded ${config.sshPublicKey} to AWS as the key pair "${name}".`);

    return name;
  }

  private async managedKeyPairExists(config: Partial<Ec2InstanceConfig>): Promise<boolean> {
    const $ = getPty();
    const { data, status } = await $.spawnSafe(`${this.aws(config)} ec2 describe-key-pairs --output text --query KeyPairs[].KeyName --filters ${shellArgs([
      `Name=key-name,Values=${keyPairName(config.instanceName!)}`,
      `Name=tag:${MANAGED_TAG},Values=true`,
    ])}`, { interactive: true });

    return status === SpawnStatus.SUCCESS && data.trim().length > 0;
  }

  private async ensureSecurityGroup(config: Ec2InstanceConfig): Promise<string> {
    const existing = await this.findManagedSecurityGroup(config);
    if (existing) {
      return existing;
    }

    const $ = getPty();
    const name = securityGroupName(config.instanceName);
    const { data } = await $.spawn(`${this.aws(config)} ec2 create-security-group --group-name ${shellArg(name)} --description ${shellArg(`SSH access to ${config.instanceName}, created by Codify`)} --tag-specifications ${shellArg(JSON.stringify([
      { ResourceType: 'security-group', Tags: [{ Key: MANAGED_TAG, Value: 'true' }] },
    ]))} --query GroupId --output text`, { interactive: true });
    const groupId = data.trim();

    const cidrs = config.sshAllowedCidrs ?? [await this.myIpCidr()];
    await $.spawn(`${this.aws(config)} ec2 authorize-security-group-ingress --group-id ${shellArg(groupId)} --ip-permissions ${shellArg(JSON.stringify([{
      IpProtocol: 'tcp',
      FromPort: 22,
      ToPort: 22,
      IpRanges: cidrs.map((CidrIp) => ({ CidrIp, Description: 'SSH' })),
    }]))}`, { interactive: true });
    Utils.log(`Created the security group "${name}" (${groupId}) that allows SSH from ${cidrs.join(', ')}.`);

    return groupId;
  }

  private async findManagedSecurityGroup(config: Partial<Ec2InstanceConfig>): Promise<null | string> {
    const $ = getPty();
    const { data, status } = await $.spawnSafe(`${this.aws(config)} ec2 describe-security-groups --output text --query SecurityGroups[0].GroupId --filters ${shellArgs([
      `Name=group-name,Values=${securityGroupName(config.instanceName!)}`,
      `Name=tag:${MANAGED_TAG},Values=true`,
    ])}`, { interactive: true });

    const groupId = data?.trim();
    return status === SpawnStatus.SUCCESS && groupId && groupId !== 'None' ? groupId : null;
  }

  private async myIpCidr(): Promise<string> {
    const response = await fetch('https://checkip.amazonaws.com');
    const ip = (await response.text()).trim();
    if (!response.ok || !/^(?:\d{1,3}\.){3}\d{1,3}$/.test(ip)) {
      throw new Error('Unable to find your public IP address. Set sshAllowedCidrs instead.');
    }

    return `${ip}/32`;
  }

  private async start(config: Ec2InstanceConfig, instanceId: string): Promise<void> {
    const $ = getPty();
    await $.spawn(`${this.aws(config)} ec2 start-instances --instance-ids ${shellArg(instanceId)}`, { interactive: true });
    await this.wait(config, 'instance-running', instanceId);
  }

  private async stop(config: Ec2InstanceConfig, instanceId: string): Promise<void> {
    const $ = getPty();
    await $.spawn(`${this.aws(config)} ec2 stop-instances --instance-ids ${shellArg(instanceId)}`, { interactive: true });
    await this.wait(config, 'instance-stopped', instanceId);
  }

  private async wait(config: Partial<Ec2InstanceConfig>, condition: string, instanceId: string): Promise<void> {
    const $ = getPty();
    await $.spawn(`${this.aws(config)} ec2 wait ${condition} --instance-ids ${shellArg(instanceId)}`, { interactive: true });
  }
}
