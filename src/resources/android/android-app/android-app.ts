import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  getPty,
  untildify,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import path from 'node:path';

import { shellArg } from '../../../utils/shell-escape.js';
import { PACKAGE_NAME_REGEX } from '../../firebase/firebase-utils.js';
import { addCompileSdkMinor, compileSdkOf } from './android-app-utils.js';

export const schema = z
  .object({
    directory: z
      .string()
      .describe('Folder to create the app in (e.g. ~/projects/notes-android). Nothing happens when it already exists.'),
    appName: z
      .string()
      .regex(/^[\p{L}\p{N}][\p{L}\p{N} '&.-]{0,49}$/u)
      .describe('The name under the app\'s icon (e.g. "Notes").'),
    applicationId: z
      .string()
      .regex(PACKAGE_NAME_REGEX)
      .describe('The app\'s package name (applicationId), in reverse domain style (e.g. com.yourname.notes). It\'s the app\'s ID on Google Play and in Firebase, and can\'t change once the app is published.'),
    minSdk: z
      .number()
      .int()
      .min(21)
      .optional()
      .describe('The oldest Android API level the app runs on (e.g. 26 for Android 8). Defaults to the template\'s, 24 today.'),
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/android/android-app/README.md' })
  .describe('Creates a new, empty Android app (Kotlin and Jetpack Compose, one screen) with Google\'s Android CLI (android create), and installs the SDK platform it builds with. Runs once, when the folder doesn\'t exist yet, and never deletes it.');

export type AndroidAppConfig = z.infer<typeof schema>;

const defaultConfig: Partial<AndroidAppConfig> = {
  directory: '<Replace me here!>',
  appName: '<Replace me here!>',
  applicationId: '<Replace me here!>',
};

const exampleNewApp: ExampleConfig = {
  title: 'New Compose app',
  description: 'Installs the Android CLI and a JDK, then creates an empty Jetpack Compose app ready to build with ./gradlew.',
  configs: [
    { type: 'jenv', add: ['21'], global: '21' },
    { type: 'android-cli', sdkPackages: ['platform-tools', 'build-tools/37.0.0'] },
    { type: 'android-app', directory: '~/projects/notes-android', appName: 'Notes', applicationId: 'com.yourname.notes' },
  ],
};

const exampleToTesters: ExampleConfig = {
  title: 'New app sent to testers',
  description: 'Creates an empty Compose app and sends a build to your phone with Firebase App Distribution.',
  configs: [
    { type: 'android-app', directory: '~/projects/notes-android', appName: 'Notes', applicationId: 'com.yourname.notes' },
    { type: 'firebase-app', projectId: 'yourname-notes', androidPackageName: 'com.yourname.notes' },
    { type: 'fastlane-project', directory: '~/projects/notes-android', android: { packageName: 'com.yourname.notes', firebaseProjectId: 'yourname-notes', testers: ['you@example.com'] } },
    { type: 'fastlane-lane', directory: '~/projects/notes-android', lane: 'android firebase' },
  ],
};

export class AndroidAppResource extends Resource<AndroidAppConfig> {
  getSettings(): ResourceSettings<AndroidAppConfig> {
    return {
      id: 'android-app',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      requires: ['android-cli'],
      dependencies: ['jenv', 'java'],
      parameterSettings: {
        directory: { type: 'directory' },
        // Only whether the folder exists is tracked: an app that changed since is still the user's app
        appName: { setting: true },
        applicationId: { setting: true },
        minSdk: { type: 'number', setting: true },
      },
      allowMultiple: {
        identifyingParameters: ['directory'],
      },
      import: {
        disabled: true,
      },
      destroy: {
        mode: 'never',
      },
      registry: {
        category: ResourceCategory.MOBILE_DEVELOPMENT,
        keywords: ['android', 'kotlin', 'jetpack-compose', 'compose', 'gradle', 'starter', 'scaffold'],
        homepage: 'https://developer.android.com/tools/agents/android-cli/commands/create',
        defaultConfig,
        exampleConfigs: {
          example1: exampleNewApp,
          example2: exampleToTesters,
        },
      },
    };
  }

  override async refresh(parameters: Partial<AndroidAppConfig>): Promise<Partial<AndroidAppConfig> | null> {
    return parameters.directory && await exists(untildify(parameters.directory)) ? parameters : null;
  }

  override async create(plan: CreatePlan<AndroidAppConfig>): Promise<void> {
    const { appName, applicationId, minSdk } = plan.desiredConfig;
    const directory = untildify(plan.desiredConfig.directory);
    const $ = getPty();

    await fs.mkdir(path.dirname(directory), { recursive: true });
    await $.spawn([
      'android create --no-metrics',
      `--name=${shellArg(appName)}`,
      `--application-id=${shellArg(applicationId)}`,
      `--namespace=${shellArg(applicationId)}`,
      ...(minSdk ? [`--min-sdk=${minSdk}`] : []),
      `--output=${shellArg(directory)}`,
    ].join(' '), { interactive: true });

    // The template builds with the newest SDK platform as `compileSdk = 37`, which Gradle looks for as android-37. Newer
    // platforms are only published as android-37.0, android-37.1...: install it and point the build at it, or the
    // first build stops at a missing platform
    const buildFile = path.join(directory, 'app', 'build.gradle.kts');
    const buildGradle = await fs.readFile(buildFile, 'utf8').catch(() => '');
    const compileSdk = compileSdkOf(buildGradle);
    if (compileSdk && !(await this.installPlatform(`platforms/android-${compileSdk}`))) {
      if (await this.installPlatform(`platforms/android-${compileSdk}.0`)) {
        await fs.writeFile(buildFile, addCompileSdkMinor(buildGradle));
      } else {
        Utils.log(`Couldn't install the Android ${compileSdk} SDK platform the app builds with. Install it with \`android sdk install platforms/android-${compileSdk}.0\` and add \`compileSdkMinor = 0\` under compileSdk in app/build.gradle.kts if the first build asks for it.`);
      }
    }
  }

  // Never deletes the app: it holds the user's work.
  override async destroy(_plan: DestroyPlan<AndroidAppConfig>): Promise<void> {}

  private async installPlatform(pkg: string): Promise<boolean> {
    const { status } = await getPty().spawnSafe(`android sdk install --no-metrics ${shellArg(pkg)}`, { interactive: true });
    return status === SpawnStatus.SUCCESS;
  }
}

async function exists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}
