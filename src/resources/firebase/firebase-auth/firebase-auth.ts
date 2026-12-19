import { CreatePlan, DestroyPlan, ExampleConfig, Resource, ResourceSettings, SpawnStatus, getPty, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { exampleFirebaseDistribution } from '../examples.js';

export const schema = z
  .object({
    noLocalhost: z
      .boolean()
      .optional()
      .describe('Log in by copying a code from the browser instead of the localhost callback. Use this in VMs, containers and SSH sessions where the browser can\'t reach the machine. Defaults to false.'),
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/firebase/firebase-auth/README.md' })
  .describe('Logs the Firebase CLI in to your Google account through the browser, so it (and the fastlane Firebase App Distribution plugin, which reuses the login) can create projects and upload builds.');

export type FirebaseAuthConfig = z.infer<typeof schema>;

const exampleNoLocalhost: ExampleConfig = {
  title: 'Log in from a VM or over SSH',
  description: 'Logs in with a code you copy from the browser, for machines the browser can\'t reach.',
  configs: [
    { type: 'firebase-cli' },
    { type: 'firebase-auth', noLocalhost: true },
  ],
};

export class FirebaseAuthResource extends Resource<FirebaseAuthConfig> {
  getSettings(): ResourceSettings<FirebaseAuthConfig> {
    return {
      id: 'firebase-auth',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      requires: ['firebase-cli'],
      parameterSettings: {
        noLocalhost: { type: 'boolean', setting: true },
      },
      registry: {
        category: ResourceCategory.CLOUD_INFRASTRUCTURE,
        keywords: ['firebase', 'login', 'google'],
        homepage: 'https://firebase.google.com/docs/cli#sign-in-test-cli',
        defaultConfig: {},
        exampleConfigs: {
          example1: exampleFirebaseDistribution,
          example2: exampleNoLocalhost,
        },
      },
    };
  }

  // --json implies --non-interactive, and the command needs a login
  async refresh(): Promise<Partial<FirebaseAuthConfig> | null> {
    const { status } = await getPty().spawnSafe('firebase projects:list --json');
    return status === SpawnStatus.SUCCESS ? {} : null;
  }

  // The CLI asks two yes/no questions (Gemini in Firebase, usage statistics) before it opens the browser
  async create(plan: CreatePlan<FirebaseAuthConfig>): Promise<void> {
    const flags = plan.desiredConfig.noLocalhost ? ' --no-localhost' : '';
    await getPty().spawn(`firebase login${flags}`, { interactive: true, stdin: true });
  }

  async destroy(_plan: DestroyPlan<FirebaseAuthConfig>): Promise<void> {
    await getPty().spawn('firebase logout', { interactive: true });
  }
}
