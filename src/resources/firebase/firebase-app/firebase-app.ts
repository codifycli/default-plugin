import chalk from 'chalk';
import {
  CodifyCliSender,
  CreatePlan,
  ExampleConfig,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { shellArg } from '../../../utils/shell-escape.js';
import { exampleFirebaseDistribution } from '../examples.js';
import {
  APP_DISTRIBUTION_DOCS,
  PACKAGE_NAME_REGEX,
  PROJECT_ID_REGEX,
  TOS_URL,
  appDistributionUrl,
  findAndroidApp,
  hasProject,
  isProjectIdTaken,
  isTermsOfServiceError,
  projectDisplayName,
  projectUrl,
} from '../firebase-utils.js';

export const schema = z
  .object({
    projectId: z
      .string()
      .regex(PROJECT_ID_REGEX)
      .describe('The Firebase project to use, created when it doesn\'t exist (e.g. yourname-notes). 6 to 30 lowercase letters, digits and dashes, starting with a letter. Project IDs are unique across all of Google Cloud, so add something personal.'),
    projectName: z
      .string()
      .optional()
      .describe('Display name of a new project, 4 to 30 characters (e.g. "Notes"). Defaults to the project ID.'),
    androidPackageName: z
      .string()
      .regex(PACKAGE_NAME_REGEX)
      .describe('The Android app\'s package name, the applicationId in app/build.gradle(.kts) (e.g. com.yourname.notes). Registered with the project when it isn\'t yet.'),
    appName: z
      .string()
      .optional()
      .describe('Display name of the app in the Firebase console (e.g. "Notes for Android"). Defaults to the package name.'),
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/firebase/firebase-app/README.md' })
  .describe('Creates a Firebase project (when it doesn\'t exist) and registers an Android app in it, then walks you through turning on App Distribution, so builds can be sent to testers with fastlane or the Firebase CLI. Needs firebase-auth.');

export type FirebaseAppConfig = z.infer<typeof schema>;

const defaultConfig: Partial<FirebaseAppConfig> = {
  projectId: '<Replace me here!>',
  androidPackageName: '<Replace me here!>',
};

const exampleExistingProject: ExampleConfig = {
  title: 'Register an app in an existing project',
  description: 'Adds the com.yourname.notes Android app to a Firebase project you already have.',
  configs: [
    { type: 'firebase-auth' },
    { type: 'firebase-app', projectId: 'yourname-apps', androidPackageName: 'com.yourname.notes', appName: 'Notes' },
  ],
};

export class FirebaseAppResource extends Resource<FirebaseAppConfig> {
  getSettings(): ResourceSettings<FirebaseAppConfig> {
    return {
      id: 'firebase-app',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      requires: ['firebase-auth'],
      parameterSettings: {
        // Names are only used to create the project and the app: rename them in the Firebase console
        projectName: { setting: true },
        appName: { setting: true },
      },
      allowMultiple: {
        identifyingParameters: ['projectId', 'androidPackageName'],
      },
      import: {
        disabled: true,
      },
      destroy: {
        mode: 'never',
      },
      registry: {
        category: ResourceCategory.CLOUD_INFRASTRUCTURE,
        keywords: ['firebase', 'app-distribution', 'android', 'testers', 'beta', 'google'],
        homepage: 'https://firebase.google.com/docs/app-distribution',
        defaultConfig,
        exampleConfigs: {
          example1: exampleFirebaseDistribution,
          example2: exampleExistingProject,
        },
      },
    };
  }

  async refresh(parameters: Partial<FirebaseAppConfig>): Promise<Partial<FirebaseAppConfig> | null> {
    const { projectId, androidPackageName } = parameters;
    if (!projectId || !androidPackageName) {
      return null;
    }

    const { data } = await getPty().spawnSafe(`firebase apps:list ANDROID --project ${shellArg(projectId)} --json`);
    return findAndroidApp(data, androidPackageName) ? { androidPackageName, projectId } : null;
  }

  async create(plan: CreatePlan<FirebaseAppConfig>): Promise<void> {
    const { projectId, androidPackageName, appName, projectName } = plan.desiredConfig;
    const $ = getPty();

    const projects = await $.spawnSafe('firebase projects:list --json', { interactive: true });
    if (!hasProject(projects.data, projectId)) {
      await this.createProject(projectId, projectDisplayName(projectId, projectName));
    }

    const apps = await $.spawnSafe(`firebase apps:list ANDROID --project ${shellArg(projectId)} --json`, { interactive: true });
    if (!findAndroidApp(apps.data, androidPackageName)) {
      await $.spawn(
        `firebase apps:create ANDROID ${shellArg(appName ?? androidPackageName)} --package-name ${shellArg(androidPackageName)} --project ${shellArg(projectId)} --non-interactive`,
        { interactive: true },
      );
    }

    // App Distribution has no API to turn it on: it's a button in the console, once per app
    await $.spawnSafe(`${Utils.isMacOS() ? 'open' : 'xdg-open'} ${shellArg(appDistributionUrl(projectId))}`);
    await CodifyCliSender.requestPressKeyToContinuePrompt(distributionInstructions(projectId, androidPackageName));
  }

  async destroy(): Promise<void> {}

  private async createProject(projectId: string, displayName: string): Promise<void> {
    const $ = getPty();
    const create = await $.spawnSafe(
      `firebase projects:create ${shellArg(projectId)} --display-name ${shellArg(displayName)} --non-interactive`,
      { interactive: true },
    );
    if (create.status === SpawnStatus.SUCCESS) {
      return;
    }

    if (isTermsOfServiceError(create.data)) {
      // The Google Cloud project exists by now: Firebase is added to it once the terms are accepted
      await $.spawnSafe(`${Utils.isMacOS() ? 'open' : 'xdg-open'} ${shellArg(TOS_URL)}`);
      await CodifyCliSender.requestPressKeyToContinuePrompt(termsInstructions());
      await $.spawn(`firebase projects:addfirebase ${shellArg(projectId)} --non-interactive`, { interactive: true });
      return;
    }

    if (isProjectIdTaken(create.data)) {
      throw new Error(`The Firebase project ID "${projectId}" is taken: project IDs are unique across all of Google Cloud. Pick another one (add your name or a number).`);
    }

    throw new Error(`firebase projects:create failed:\n${create.data.trim()}`);
  }
}

function termsInstructions(): string {
  return [
    chalk.bold('Accept the Firebase terms'),
    'This Google account hasn\'t used Firebase before, so Google needs you to accept its terms once. The Firebase',
    'console is open in your browser:',
    '  1. Read and accept the Firebase Terms of Service.',
    '  2. Come back here. You don\'t need to create a project in the console: Codify does that.',
    '',
    chalk.underline(TOS_URL),
    '',
    'Press any key once you have accepted them.',
  ].join('\n');
}

function distributionInstructions(projectId: string, packageName: string): string {
  return [
    chalk.bold('Turn on App Distribution'),
    `Codify registered ${packageName} in the Firebase project ${projectId}. Firebase only lets you turn on App`,
    'Distribution in the console (once per app). It\'s open in your browser:',
    `  1. If the page asks for an app, pick ${packageName} at the top.`,
    '  2. Click "Get started".',
    '  3. That\'s it: Codify uploads builds and invites your testers by email.',
    '',
    `Your project: ${chalk.underline(projectUrl(projectId))}`,
    `How it works: ${chalk.underline(APP_DISTRIBUTION_DOCS)}`,
    '',
    chalk.underline(appDistributionUrl(projectId)),
    '',
    'Press any key once you clicked "Get started".',
  ].join('\n');
}
