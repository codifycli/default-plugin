import { CreatePlan, DestroyPlan, ExampleConfig, Resource, ResourceSettings, getPty, untildify, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import path from 'node:path';

import { FLUTTER_PLATFORMS, ORG_REGEX, createCommand, projectNameProblem } from './flutter-app-utils.js';

export const schema = z
  .object({
    directory: z
      .string()
      .describe('Folder to create the app in (e.g. ~/projects/notes). Nothing happens when it already exists. The folder name becomes the Dart package name, so use lowercase letters, numbers and underscores.'),
    org: z
      .string()
      .regex(ORG_REGEX)
      .describe('Your reverse domain (e.g. com.yourname). The app\'s IDs are <org>.<folder name>: com.yourname.notes on Android and iOS (underscores become camelCase on iOS).'),
    empty: z
      .boolean()
      .optional()
      .describe('Create a bare app with one Hello World screen instead of Flutter\'s counter app, which shows how state works. Defaults to false.'),
    platforms: z
      .array(z.enum(FLUTTER_PLATFORMS))
      .optional()
      .describe('Platforms to create the app for (e.g. ["ios", "android"]). Defaults to all of them; add more later with `flutter create --platforms <name> .`.'),
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/flutter-app/README.md' })
  .describe('Creates a new Flutter app with flutter create: the counter app, or an empty one. Runs once, when the folder doesn\'t exist yet, and never deletes it.');

export type FlutterAppConfig = z.infer<typeof schema>;

const defaultConfig: Partial<FlutterAppConfig> = {
  directory: '<Replace me here!>',
  org: '<Replace me here!>',
};

const exampleCounter: ExampleConfig = {
  title: 'New Flutter app',
  description: 'Installs Flutter and creates its counter app for iOS and Android, ready for flutter run.',
  configs: [
    { type: 'homebrew', casks: ['flutter'], os: ['macOS'] },
    { type: 'flutter-app', directory: '~/projects/notes', org: 'com.yourname', platforms: ['ios', 'android'], dependsOn: ['homebrew'] },
  ],
};

const exampleToTesters: ExampleConfig = {
  title: 'New Flutter app sent to testers',
  description: 'Creates an empty Flutter app and sends the Android build to your phone with Firebase App Distribution.',
  configs: [
    { type: 'flutter-app', directory: '~/projects/notes', org: 'com.yourname', empty: true },
    { type: 'firebase-app', projectId: 'yourname-notes', androidPackageName: 'com.yourname.notes' },
    { type: 'fastlane-project', directory: '~/projects/notes', flutter: true, android: { packageName: 'com.yourname.notes', firebaseProjectId: 'yourname-notes', testers: ['you@example.com'] } },
    { type: 'fastlane-lane', directory: '~/projects/notes', lane: 'android firebase' },
  ],
};

export class FlutterAppResource extends Resource<FlutterAppConfig> {
  getSettings(): ResourceSettings<FlutterAppConfig> {
    return {
      id: 'flutter-app',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      dependencies: ['homebrew', 'snap', 'asdf-install', 'mise-tool'],
      parameterSettings: {
        directory: { type: 'directory' },
        // Only whether the folder exists is tracked: an app that changed since is still the user's app
        org: { setting: true },
        empty: { type: 'boolean', setting: true, primary: true },
        platforms: { setting: true },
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
        keywords: ['flutter', 'dart', 'ios', 'android', 'starter', 'scaffold', 'cross-platform'],
        homepage: 'https://docs.flutter.dev/reference/create-new-app',
        defaultConfig,
        exampleConfigs: {
          example1: exampleCounter,
          example2: exampleToTesters,
        },
      },
    };
  }

  override async refresh(parameters: Partial<FlutterAppConfig>): Promise<Partial<FlutterAppConfig> | null> {
    return parameters.directory && await exists(untildify(parameters.directory)) ? parameters : null;
  }

  override async create(plan: CreatePlan<FlutterAppConfig>): Promise<void> {
    const directory = untildify(plan.desiredConfig.directory);
    const name = path.basename(directory);
    const problem = projectNameProblem(name);
    if (problem) {
      throw new Error(`flutter-app: ${problem}.`);
    }

    await fs.mkdir(path.dirname(directory), { recursive: true });
    // flutter comes from the shell startup file on Linux (snap) or Homebrew's PATH, so the shell is interactive
    await getPty().spawn(createCommand({ ...plan.desiredConfig, name }), { cwd: path.dirname(directory), interactive: true });
  }

  // Never deletes the app: it holds the user's work.
  override async destroy(_plan: DestroyPlan<FlutterAppConfig>): Promise<void> {}
}

async function exists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}
