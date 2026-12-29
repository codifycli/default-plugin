import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  SpawnStatus,
  getPty,
  z
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { shellArg } from '../../../utils/shell-escape.js';
import { suggestLines } from '../../../utils/suggest-lines.js';
import { exampleAwsCliConfigs } from '../examples.js';
import {
  configProfileHeader,
  profilesUsingSsoSession,
  readSection,
  removeSection,
  setSectionValues,
  ssoSessionHeader,
} from './aws-ini.js';
import { CSVCredentialsTransformation } from './csv-credentials-transformation.js';

const CONFIG_PATH = () => process.env.AWS_CONFIG_FILE ?? path.join(os.homedir(), '.aws', 'config');
const CREDENTIALS_PATH = () => process.env.AWS_SHARED_CREDENTIALS_FILE ?? path.join(os.homedir(), '.aws', 'credentials');

/** Config keys of the parameters that are written with aws configure set. */
const AWS_CONFIGURE_KEYS: Record<string, string> = {
  awsAccessKeyId: 'aws_access_key_id',
  awsSecretAccessKey: 'aws_secret_access_key',
  region: 'region',
  output: 'output',
  metadataServiceTimeout: 'metadata_service_timeout',
  metadataServiceNumAttempts: 'metadata_service_num_attempts',
};

const ssoSchema = z.object({
  startUrl: z.string().describe('The AWS access portal URL of your organization, e.g. https://my-company.awsapps.com/start.'),
  region: z.string().describe('The region IAM Identity Center is set up in (not always the region you deploy to).'),
  accountId: z.string().describe('The 12 digit ID of the AWS account to sign in to.'),
  roleName: z.string().describe('The permission set (role) to use in that account, e.g. AdministratorAccess or ReadOnlyAccess.'),
  sessionName: z.string().optional().describe('Name of the [sso-session] section the login is shared through. Defaults to the profile name. Profiles with the same session name share one login.'),
}).optional()
  .describe('Sign in with IAM Identity Center (AWS SSO) instead of access keys. Run aws sso login --profile <profile> after apply. Cannot be combined with access keys.');

export const schema = z.object({
  profile: z.string().default('default').describe('Name of the profile, used with aws --profile <name>. Defaults to "default".'),
  awsAccessKeyId: z.string().optional().describe('Access key ID of the IAM user (starts with AKIA). Leave the keys out to only set the region and output, or use sso.'),
  awsSecretAccessKey: z.string().optional().describe('Secret access key that goes with awsAccessKeyId. Use a secret reference, e.g. ${{ secrets.user.AWS_SECRET_ACCESS_KEY }}.'),
  csvCredentials: z.string().optional().describe('Path to the access key CSV file downloaded from the AWS console. Use instead of awsAccessKeyId and awsSecretAccessKey.'),
  sso: ssoSchema,
  region: z.string().optional().describe('Default region for commands (e.g. us-east-1).'),
  output: z.string().optional().describe('Output format of commands: json (default), yaml, yaml-stream, text or table.'),
  metadataServiceTimeout: z.string().optional().describe('Seconds to wait for the EC2 instance metadata service when looking for credentials (metadata_service_timeout).'),
  metadataServiceNumAttempts: z.string().optional().describe('How many times to try the EC2 instance metadata service when looking for credentials (metadata_service_num_attempts).'),
})
  .refine((c) => !c.sso || (!c.awsAccessKeyId && !c.awsSecretAccessKey && !c.csvCredentials), {
    message: 'Use either sso or access keys (awsAccessKeyId, awsSecretAccessKey or csvCredentials), not both.',
  })
  .refine((c) => !c.awsAccessKeyId === !c.awsSecretAccessKey || Boolean(c.csvCredentials), {
    message: 'awsAccessKeyId and awsSecretAccessKey must be set together.',
  })
  .describe('Configures an AWS CLI profile in ~/.aws/config (and ~/.aws/credentials for access keys): IAM Identity Center (SSO) or access keys, default region and output format. Access keys and sso cannot be combined, and both keys must be set together.');

export type AwsProfileConfig = z.infer<typeof schema>;

const defaultConfig: Partial<AwsProfileConfig> = {
  profile: 'default',
  region: '<Replace me here!>',
  output: 'json',
}

const exampleSso: ExampleConfig = {
  title: 'AWS profile with IAM Identity Center (SSO)',
  description: 'Configure a profile that signs in through your organization\'s AWS access portal, so no access keys are stored on the machine.',
  configs: [{
    type: 'aws-profile',
    profile: 'dev',
    sso: {
      startUrl: 'https://my-company.awsapps.com/start',
      region: 'us-east-1',
      accountId: '<Replace me here!>',
      roleName: 'AdministratorAccess',
    },
    region: 'us-east-1',
    output: 'json',
  }]
}


export class AwsProfileResource extends Resource<AwsProfileConfig> {

  getSettings(): ResourceSettings<AwsProfileConfig> {
    return {
      id: 'aws-profile',
      operatingSystems: [OS.Darwin, OS.Linux],
      dependencies: ['aws-cli'],
      schema,
      parameterSettings: {
        awsAccessKeyId: { canModify: true },
        awsSecretAccessKey: { canModify: true, isSensitive: true },
        sso: { canModify: true },
        csvCredentials: { type: 'file', setting: true }, // Type setting means it won't be included in the plan calculation
        output: { default: 'json', canModify: true },
        profile: {
          default: 'default',
          canModify: true,
          suggest: (query) => suggestLines('aws configure list-profiles', query),
        },
        metadataServiceNumAttempts: { canModify: true, setting: true },
        metadataServiceTimeout: { canModify: true, setting: true },
        region: { canModify: true, primary: true },
      },
      transformation: CSVCredentialsTransformation,
      allowMultiple: {
        identifyingParameters: ['profile'],
        findAllParameters: async () => {
          const $ = getPty();
          const { status } = await $.spawnSafe('which aws');
          if (status === 'error') {
            return [];
          }

          const { data } = await $.spawnSafe('aws configure list-profiles')

          return data
            ?.split(/\n/)
            ?.filter(Boolean)
            ?.map((profile) => ({ profile }))
          ?? [];
        }
      },
      refreshInput: {
        requiredParameters: ['profile'],
      },
      registry: {
        category: ResourceCategory.CLOUD_INFRASTRUCTURE,
        keywords: ['aws', 'amazon', 'credentials', 'sso', 'identity-center'],
        homepage: 'https://aws.amazon.com/cli/',
        defaultConfig,
        exampleConfigs: {
          example1: exampleSso,
          example2: exampleAwsCliConfigs.example1,
        },
      },
    };
  }

  override async validate(parameters: Partial<AwsProfileConfig>): Promise<void> {
    // if (parameters.csvCredentials
    //   && (parameters.awsAccessKeyId || parameters.awsSecretAccessKey)) {
    //   throw new Error('Csv credentials cannot be added together with awsAccessKeyId or awsSecretAccessKey')
    // }
  }

  override async refresh(parameters: Partial<AwsProfileConfig>): Promise<Partial<AwsProfileConfig> | null> {
    const $ = getPty();

    const profile = parameters.profile!;

    // Make sure aws-cli is installed
    const { status: awsStatus } = await $.spawnSafe('which aws');
    if (awsStatus === SpawnStatus.ERROR) {
      return null;
    }

    // Check if the profile exists
    const { data: profiles } = await $.spawn('aws configure list-profiles');
    if (!profiles.split(/\r?\n/).map((p) => p.trim()).includes(profile)) {
      return null;
    }

    const awsAccessKeyId = await this.getAwsConfigureValueOrNull('aws_access_key_id', profile);
    const awsSecretAccessKey = await this.getAwsConfigureValueOrNull('aws_secret_access_key', profile);

    const result: Partial<AwsProfileConfig> = {
      awsAccessKeyId: awsAccessKeyId ?? undefined,
      awsSecretAccessKey: awsSecretAccessKey ?? undefined,
      profile,
    };

    if (parameters.sso !== undefined) {
      result.sso = await this.readSso(profile, parameters.sso?.sessionName !== undefined);
    }

    if (parameters.region !== undefined) {
      result.region = await this.getAwsConfigureValueOrNull('region', profile);
    }

    if (parameters.output !== undefined) {
      result.output = await this.getAwsConfigureValueOrNull('output', profile);
    }

    if (parameters.metadataServiceTimeout) {
      const metadataServiceTimeout = await this.getAwsConfigureValueOrNull('metadata_service_timeout', profile);
      if (metadataServiceTimeout) {
        result.metadataServiceTimeout = metadataServiceTimeout;
      }
    }

    if (parameters.metadataServiceNumAttempts) {
      const metadataServiceNumAttempts = await this.getAwsConfigureValueOrNull('metadata_service_num_attempts', profile);
      if (metadataServiceNumAttempts) {
        result.metadataServiceNumAttempts = metadataServiceNumAttempts;
      }
    }

    return result;
  }

  override async create(plan: CreatePlan<AwsProfileConfig>): Promise<void> {
    const $ = getPty();

    // Assert that aws-cli is installed
    await $.spawn('which aws', { interactive: true })

    const {
      awsAccessKeyId,
      awsSecretAccessKey,
      metadataServiceNumAttempts,
      metadataServiceTimeout,
      output,
      profile,
      region,
      sso,
    } = plan.desiredConfig;

    if (awsAccessKeyId && awsSecretAccessKey) {
      await this.setAwsConfigureValue('aws_access_key_id', awsAccessKeyId, profile);
      await this.setAwsConfigureValue('aws_secret_access_key', awsSecretAccessKey, profile);
    }

    if (sso) {
      await this.writeSso(profile, sso);
    }

    if (region) {
      await this.setAwsConfigureValue('region', region, profile);
    }

    if (output) {
      await this.setAwsConfigureValue('output', output, profile);
    }

    if (metadataServiceTimeout) {
      await this.setAwsConfigureValue('metadata_service_timeout', metadataServiceTimeout, profile);
    }

    if (metadataServiceNumAttempts) {
      await this.setAwsConfigureValue('metadata_service_num_attempts', metadataServiceNumAttempts, profile);
    }

    // aws configure list-profiles only lists profiles that have a section. Make sure a profile with only defaults has one.
    if (!sso && !awsAccessKeyId && !region && !output) {
      await this.editFile(CONFIG_PATH(), (text) => setSectionValues(text, configProfileHeader(profile), {}));
    }
  }

  override async modify(
    pc: ParameterChange<AwsProfileConfig>,
    plan: ModifyPlan<AwsProfileConfig>
  ): Promise<void> {
    const { profile } = plan.desiredConfig;

    if (pc.name === 'sso') {
      if (pc.newValue) {
        await this.writeSso(profile, pc.newValue);
      } else {
        await this.removeSso(profile, pc.previousValue);
      }

      return;
    }

    const key = AWS_CONFIGURE_KEYS[pc.name as string];
    if (!key) {
      return;
    }

    await this.setAwsConfigureValue(key, pc.newValue, profile);
  }

  override async destroy(plan: DestroyPlan<AwsProfileConfig>): Promise<void> {
    const { profile, sso } = plan.currentConfig;

    if (sso) {
      await this.removeSso(profile, sso);
    }

    await this.editFile(CREDENTIALS_PATH(), (text) => removeSection(text, profile));
    await this.editFile(CONFIG_PATH(), (text) => removeSection(text, configProfileHeader(profile)));
  }

  private async readSso(profile: string, includeSessionName: boolean): Promise<AwsProfileConfig['sso'] | undefined> {
    const config = await fs.readFile(CONFIG_PATH(), 'utf8').catch(() => '');
    const profileValues = readSection(config, configProfileHeader(profile));
    const sessionName = profileValues?.sso_session;
    if (!profileValues || !sessionName) {
      return undefined;
    }

    const session = readSection(config, ssoSessionHeader(sessionName));
    return {
      startUrl: session?.sso_start_url ?? '',
      region: session?.sso_region ?? '',
      accountId: profileValues.sso_account_id ?? '',
      roleName: profileValues.sso_role_name ?? '',
      ...(includeSessionName ? { sessionName } : {}),
    };
  }

  private async writeSso(profile: string, sso: NonNullable<AwsProfileConfig['sso']>): Promise<void> {
    const sessionName = sso.sessionName ?? profile;
    await this.editFile(CONFIG_PATH(), (text) => {
      const withSession = setSectionValues(text, ssoSessionHeader(sessionName), {
        sso_start_url: sso.startUrl,
        sso_region: sso.region,
        sso_registration_scopes: 'sso:account:access',
      });

      return setSectionValues(withSession, configProfileHeader(profile), {
        sso_session: sessionName,
        sso_account_id: sso.accountId,
        sso_role_name: sso.roleName,
      });
    });
  }

  /** Removes the profile's SSO keys, and its [sso-session] section when no other profile uses it. */
  private async removeSso(profile: string, sso: AwsProfileConfig['sso']): Promise<void> {
    await this.editFile(CONFIG_PATH(), (text) => {
      const header = configProfileHeader(profile);
      const values = readSection(text, header) ?? {};
      const sessionName = values.sso_session ?? sso?.sessionName ?? profile;

      const remaining = Object.fromEntries(
        Object.entries(values).filter(([key]) => !['sso_session', 'sso_account_id', 'sso_role_name'].includes(key))
      );
      let result = removeSection(text, header);
      result = setSectionValues(result, header, remaining);

      if (profilesUsingSsoSession(result, sessionName).length === 0) {
        result = removeSection(result, ssoSessionHeader(sessionName));
      }

      return result;
    });
  }

  private async editFile(filePath: string, edit: (text: string) => string): Promise<void> {
    const text = await fs.readFile(filePath, 'utf8').catch(() => null);
    if (text === null && filePath === CREDENTIALS_PATH()) {
      return;
    }

    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, edit(text ?? ''), 'utf8');
  }

  private async getAwsConfigureValueOrNull(key: string, profile: string): Promise<string | undefined> {
    const $ = getPty();

    const { data, status } = await $.spawnSafe(`aws configure get ${shellArg(key)} --profile ${shellArg(profile)}`, { interactive: true });
    if (status === SpawnStatus.ERROR) {
      return undefined;
    }

    return data.trim();
  }

  private async setAwsConfigureValue(key: string, value: number | string, profile: string): Promise<void> {
    const $ = getPty();
    await $.spawn(`aws configure set ${shellArg(key)} ${shellArg(value)} --profile ${shellArg(profile)}`, { interactive: true });
  }
}
