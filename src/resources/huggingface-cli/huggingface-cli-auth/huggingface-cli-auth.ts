import {
  CreatePlan,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  SpawnStatus,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { exampleHuggingfaceFinetune } from '../examples.js';

export const schema = z
  .object({
    token: z
      .string()
      .optional()
      .describe('Hugging Face access token (from huggingface.co/settings/tokens) to sign in with. Leave it out to sign in through the browser.'),
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/huggingface-cli/huggingface-cli-auth/README.md' })
  .describe('Signs the Hugging Face CLI (hf) in to your Hugging Face account, in the browser or with an access token, so it can download private and gated models.');

export type HuggingfaceCliAuthConfig = z.infer<typeof schema>;

export class HuggingfaceCliAuthResource extends Resource<HuggingfaceCliAuthConfig> {
  getSettings(): ResourceSettings<HuggingfaceCliAuthConfig> {
    return {
      id: 'huggingface-cli-auth',
      isSensitive: true,
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      dependencies: ['huggingface-cli'],
      parameterSettings: {
        token: { canModify: true, isSensitive: true },
      },
      registry: {
        category: ResourceCategory.AI_TOOLS,
        keywords: ['hf', 'hugging-face', 'login', 'token'],
        homepage: 'https://huggingface.co/docs/huggingface_hub/en/guides/cli',
        defaultConfig: {},
        exampleConfigs: {
          example1: {
            title: 'Sign in with an access token',
            description: 'Sign hf in with a token saved as a secret on the dashboard, which needs no browser (useful on servers and VMs).',
            configs: [
              { type: 'huggingface-cli' },
              // eslint-disable-next-line no-template-curly-in-string
              { type: 'huggingface-cli-auth', token: '${{ secrets.user.HF_TOKEN }}' },
            ],
          },
          example2: exampleHuggingfaceFinetune,
        },
      },
    };
  }

  async refresh(params: Partial<HuggingfaceCliAuthConfig>): Promise<Partial<HuggingfaceCliAuthConfig> | null> {
    const $ = getPty();

    const { status } = await $.spawnSafe('hf auth whoami');
    if (status !== SpawnStatus.SUCCESS) {
      return null;
    }

    if (params.token === undefined) {
      return {};
    }

    const { data, status: tokenStatus } = await $.spawnSafe('hf auth token');
    const token = tokenStatus === SpawnStatus.SUCCESS ? findToken(data) : undefined;
    return token ? { token } : {};
  }

  async create(plan: CreatePlan<HuggingfaceCliAuthConfig>): Promise<void> {
    await this.login(plan.desiredConfig.token);
  }

  async modify(_pc: ParameterChange<HuggingfaceCliAuthConfig>, plan: ModifyPlan<HuggingfaceCliAuthConfig>): Promise<void> {
    await this.login(plan.desiredConfig.token);
  }

  async destroy(): Promise<void> {
    const $ = getPty();
    await $.spawnSafe('hf auth logout', { interactive: true });
  }

  private async login(token: string | undefined): Promise<void> {
    const $ = getPty();

    if (!token) {
      // hf asks whether to log in with the browser (it shows a URL and a code) or by pasting a token.
      await $.spawn('hf auth login', { interactive: true, stdin: true });
      return;
    }

    // Passed in the environment so the token isn't shown in the command Codify prints.
    await $.spawn('hf auth login --token "$CODIFY_HF_TOKEN"', {
      interactive: true,
      env: { CODIFY_HF_TOKEN: token.trim() },
    });
  }
}

/** The token in `hf auth token` output, skipping hints hf may print around it. */
export function findToken(output: string): string | undefined {
  return output.match(/\bhf_\w+/)?.[0];
}
