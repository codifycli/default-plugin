import chalk from 'chalk';
import { CodifyCliSender, CreatePlan, ExampleConfig, Resource, ResourceSettings, z } from '@codifycli/plugin-core';
import { RefreshContext } from '@codifycli/plugin-core/src/resource/resource.js';
import { OS, ResourceCategory } from '@codifycli/schemas';

export const schema = z.object({
  title: z.string().optional().describe('Short heading for the prompt, such as "Verify your email". Defaults to "Waiting for you".'),
  message: z.string().min(1).describe('What the user should do before continuing. Shown in the prompt as written.'),
  link: z.string().optional().describe('A page that helps with the step, such as the settings page to change. Shown under the message.'),
})
  .describe('Pauses the apply and shows a message until you press a key to confirm you\'ve done something by hand, like verifying an email or approving a sign in. It runs no commands, and it asks again on every apply.');

export type WaitForUserConfig = z.infer<typeof schema>;

const defaultConfig: Partial<WaitForUserConfig> = {
  message: '<Replace me here!>',
}

const exampleVerifyEmail: ExampleConfig = {
  title: 'Wait for an email verification',
  description: 'Stops before the deploy so a new Cloudflare account can verify its email address first.',
  configs: [{
    type: 'wait-for-user',
    title: 'Verify your Cloudflare email',
    message: 'Click the link in the email Cloudflare sent when you signed up. Cloudflare won\'t deploy Workers until you do.',
    link: 'https://dash.cloudflare.com/profile',
  }]
}

const exampleBeforeClone: ExampleConfig = {
  title: 'Ask for access before cloning',
  description: 'Waits until a teammate has given you access to a private repository, then clones it.',
  configs: [
    {
      type: 'wait-for-user',
      name: 'repo-access',
      title: 'Get access to the API repository',
      message: 'Ask in #dev-help for read access to my-org/api, and press a key once you can see it on GitHub.',
      link: 'https://github.com/my-org/api',
    },
    {
      type: 'git-repository',
      repository: 'git@github.com:my-org/api.git',
      parentDirectory: '~/projects',
      dependsOn: ['wait-for-user.repo-access'],
    },
  ]
}

export class WaitForUserResource extends Resource<WaitForUserConfig> {
  getSettings(): ResourceSettings<WaitForUserConfig> {
    return {
      id: 'wait-for-user',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      allowMultiple: true,
      import: {
        disabled: true,
      },
      destroy: {
        mode: 'never',
      },
      registry: {
        category: ResourceCategory.PROJECTS_SCRIPTS,
        keywords: ['wait', 'pause', 'confirm', 'prompt', 'manual'],
        alternatives: ['action'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleVerifyEmail,
          example2: exampleBeforeClone,
        },
      },
    }
  }

  // Nothing on the system says whether the step was done, so it's in every plan. The check after the apply gets the
  // desired config back so the apply doesn't fail its validation.
  async refresh(parameters: Partial<WaitForUserConfig>, context: RefreshContext<WaitForUserConfig>): Promise<Partial<WaitForUserConfig> | null> {
    return context.commandType === 'validationPlan' ? parameters : null;
  }

  async create(plan: CreatePlan<WaitForUserConfig>): Promise<void> {
    await CodifyCliSender.requestPressKeyToContinuePrompt(waitForUserPrompt(plan.desiredConfig));
  }

  async destroy(): Promise<void> {}
}

export function waitForUserPrompt({ title, message, link }: WaitForUserConfig): string {
  return [
    chalk.bold(title || 'Waiting for you'),
    message,
    ...(link ? ['', chalk.underline(link)] : []),
    '',
    'Press any key once you\'re done.',
  ].join('\n');
}
