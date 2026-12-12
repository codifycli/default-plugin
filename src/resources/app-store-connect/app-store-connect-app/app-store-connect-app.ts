import chalk from 'chalk';
import {
  CodifyCliSender,
  CreatePlan,
  ExampleConfig,
  Resource,
  ResourceSettings,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { shellArg } from '../../../utils/shell-escape.js';
import {
  AGREEMENTS_PAGE,
  APPS_PAGE,
  AppStoreConnectClient,
  NEW_APP_DOCS,
  readSavedKey,
} from '../asc-api.js';
import { exampleTestFlightSetup } from '../examples.js';

export const BUNDLE_ID_REGEX = /^[A-Za-z][\dA-Za-z-]*(\.[\dA-Za-z-]+)+$/;

export const schema = z
  .object({
    bundleId: z
      .string()
      .regex(BUNDLE_ID_REGEX)
      .describe('The app\'s bundle ID, in reverse domain style (e.g. com.yourname.myapp). It has to be the same as the one in the Xcode project, and unique across the App Store.'),
    appName: z
      .string()
      .min(1)
      .max(30)
      .describe('The app\'s name on the App Store, up to 30 characters (e.g. "My App"). It must be unique on the App Store: add a word if it\'s taken.'),
    sku: z
      .string()
      .regex(/^[\w.-]+$/)
      .optional()
      .describe('A reference only you see in App Store Connect (letters, numbers, dots, dashes, underscores). Defaults to the bundle ID.'),
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/app-store-connect/app-store-connect-app/README.md' })
  .describe('Gets an iOS app ready for TestFlight in App Store Connect: registers its bundle ID with Apple, then walks you through the one form Apple doesn\'t let tools fill in (New App) and checks the app is there. Needs app-store-connect-api-key. macOS only.');

export type AppStoreConnectAppConfig = z.infer<typeof schema>;

const defaultConfig: Partial<AppStoreConnectAppConfig> = {
  bundleId: '<Replace me here!>',
  appName: '<Replace me here!>',
};

const exampleApp: ExampleConfig = {
  title: 'Register an app for TestFlight',
  description: 'Registers the com.yourname.notes bundle ID and walks you through creating the app in App Store Connect, so builds can be uploaded to it.',
  configs: [
    { type: 'app-store-connect-api-key', os: ['macOS'] },
    { type: 'app-store-connect-app', bundleId: 'com.yourname.notes', appName: 'Notes by Yourname', os: ['macOS'] },
  ],
};

export class AppStoreConnectAppResource extends Resource<AppStoreConnectAppConfig> {
  getSettings(): ResourceSettings<AppStoreConnectAppConfig> {
    return {
      id: 'app-store-connect-app',
      operatingSystems: [OS.Darwin],
      schema,
      requires: ['app-store-connect-api-key'],
      parameterSettings: {
        // Only the app's existence is tracked: its name and SKU are edited in App Store Connect
        appName: { setting: true },
        sku: { setting: true },
      },
      allowMultiple: {
        identifyingParameters: ['bundleId'],
      },
      import: {
        disabled: true,
      },
      destroy: {
        mode: 'never',
      },
      registry: {
        category: ResourceCategory.MOBILE_DEVELOPMENT,
        keywords: ['app-store', 'testflight', 'ios', 'bundle-id', 'apple'],
        homepage: NEW_APP_DOCS,
        defaultConfig,
        exampleConfigs: {
          example1: exampleApp,
          example2: exampleTestFlightSetup,
        },
      },
    };
  }

  async refresh(parameters: Partial<AppStoreConnectAppConfig>): Promise<Partial<AppStoreConnectAppConfig> | null> {
    const key = await readSavedKey();
    if (!key || !parameters.bundleId) {
      return null;
    }

    const app = await (await AppStoreConnectClient.fromKey(key)).findApp(parameters.bundleId);
    return app ? { bundleId: parameters.bundleId } : null;
  }

  async create(plan: CreatePlan<AppStoreConnectAppConfig>): Promise<void> {
    const { bundleId, appName } = plan.desiredConfig;
    const sku = plan.desiredConfig.sku ?? bundleId;
    const key = await readSavedKey();
    if (!key) {
      throw new Error('No App Store Connect API key is set up. Add an app-store-connect-api-key resource before this one.');
    }

    const client = await AppStoreConnectClient.fromKey(key);
    if (!(await client.findBundleId(bundleId))) {
      await client.registerBundleId(bundleId, appName);
      Utils.log(`Registered the bundle ID ${bundleId} with Apple.`);
    }

    if (await client.findApp(bundleId)) {
      return;
    }

    await getPty().spawnSafe(`open ${shellArg(APPS_PAGE)}`);
    let problem = '';
    while (!(await client.findApp(bundleId))) {
      await CodifyCliSender.requestPressKeyToContinuePrompt(instructions({ appName, bundleId, problem, sku }));
      problem = `App Store Connect has no app with the bundle ID ${bundleId} yet. Finish the New App form and click Create.`;
    }
  }

  // Apps can only be removed in App Store Connect (App Information > Remove App), and never once a build was uploaded
  async destroy(): Promise<void> {}
}

function instructions({ appName, bundleId, problem, sku }: { appName: string; bundleId: string; problem: string; sku: string }): string {
  return [
    ...(problem ? [chalk.redBright(problem), ''] : []),
    chalk.bold(`Create "${appName}" in App Store Connect`),
    `Codify registered the bundle ID ${bundleId}. Apple doesn't let tools create the app itself, so this is one form in`,
    'your browser (Apps in App Store Connect):',
    '  1. Click + at the top left and choose New App.',
    '  2. Platforms: iOS.',
    `  3. Name: ${appName}. This is the name on the App Store and it must be unique: if it's taken, add a word.`,
    '  4. Primary Language: the language your app is in.',
    `  5. Bundle ID: pick the one ending in ${bundleId}.`,
    `  6. SKU: ${sku} (only you see it). User Access: Full Access.`,
    '  7. Click Create.',
    '',
    'New App greyed out, or a banner about agreements? The Account Holder has to accept the latest Apple Developer',
    `Program License Agreement first: ${chalk.underline(AGREEMENTS_PAGE)}`,
    `Apple's guide: ${chalk.underline(NEW_APP_DOCS)}`,
    '',
    chalk.underline(APPS_PAGE),
    '',
    'Press any key once the app is created.',
  ].join('\n');
}
