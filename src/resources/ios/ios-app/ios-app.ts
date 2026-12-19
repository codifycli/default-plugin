import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  PackageManager,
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

import { BUNDLE_ID_REGEX } from '../../app-store-connect/app-store-connect-app/app-store-connect-app.js';
import {
  GITIGNORE,
  IOS_TEMPLATES,
  TEMPLATE_COLORS,
  appIconPng,
  assetCatalog,
  projectYml,
  swiftSources,
  targetName,
} from './ios-app-files.js';

export const APP_NAME_REGEX = /^[\p{L}\p{N}][\p{L}\p{N} '&.-]{0,29}$/u;

export const schema = z
  .object({
    directory: z
      .string()
      .describe('Folder to create the app in (e.g. ~/projects/notes). Nothing happens when it already exists.'),
    appName: z
      .string()
      .regex(APP_NAME_REGEX)
      .describe('The name under the app\'s icon, up to 30 characters (e.g. "Notes"). The Xcode target is named after it without spaces.'),
    bundleId: z
      .string()
      .regex(BUNDLE_ID_REGEX)
      .describe('The app\'s bundle ID, in reverse domain style (e.g. com.yourname.notes). Use the same one in App Store Connect.'),
    teamId: z
      .string()
      .regex(/^[\dA-Z]{10}$/)
      .optional()
      .describe('Your 10 character Apple Developer Team ID (Membership details on developer.apple.com/account), so Xcode signs the app with your team right away. Leave it out to pick the team in Xcode.'),
    template: z
      .enum(IOS_TEMPLATES)
      .optional()
      .describe('"notes" (default) is a small notes app: a list of notes saved on the device with SwiftData, and an editor. "empty" is a single screen to start from scratch.'),
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/ios/ios-app/README.md' })
  .describe('Creates a new SwiftUI iPhone and iPad app with XcodeGen: a notes app or an empty one, with an app icon, automatic signing and everything TestFlight checks, ready to run in Xcode or upload with fastlane. Runs once, when the folder doesn\'t exist yet, and never deletes it. macOS only.');

export type IosAppConfig = z.infer<typeof schema>;

const defaultConfig: Partial<IosAppConfig> = {
  directory: '<Replace me here!>',
  appName: '<Replace me here!>',
  bundleId: '<Replace me here!>',
  template: 'notes',
};

const exampleNotes: ExampleConfig = {
  title: 'New notes app',
  description: 'Creates a SwiftUI notes app signed with your team, ready to open in Xcode and run on the simulator.',
  configs: [
    { type: 'xcodes', xcodeVersions: ['latest'], selected: 'latest', os: ['macOS'] },
    {
      type: 'ios-app',
      directory: '~/projects/notes',
      appName: 'Notes',
      bundleId: 'com.yourname.notes',
      teamId: 'AB12CD34EF',
      template: 'notes',
      os: ['macOS'],
    },
  ],
};

const exampleTestFlight: ExampleConfig = {
  title: 'New app on TestFlight',
  description: 'Creates an empty SwiftUI app, registers it in App Store Connect and uploads the first build to TestFlight.',
  configs: [
    { type: 'ios-app', directory: '~/projects/hello', appName: 'Hello', bundleId: 'com.yourname.hello', teamId: 'AB12CD34EF', template: 'empty', os: ['macOS'] },
    { type: 'app-store-connect-app', bundleId: 'com.yourname.hello', appName: 'Hello by Yourname', os: ['macOS'] },
    { type: 'fastlane-project', directory: '~/projects/hello', ios: { bundleId: 'com.yourname.hello', teamId: 'AB12CD34EF' }, os: ['macOS'] },
    { type: 'fastlane-lane', directory: '~/projects/hello', lane: 'ios testflight', os: ['macOS'] },
  ],
};

export class IosAppResource extends Resource<IosAppConfig> {
  getSettings(): ResourceSettings<IosAppConfig> {
    return {
      id: 'ios-app',
      operatingSystems: [OS.Darwin],
      schema,
      requires: { macOS: ['homebrew'] },
      dependencies: ['xcodes'],
      parameterSettings: {
        directory: { type: 'directory' },
        // Only whether the folder exists is tracked: an app that changed since is still the user's app
        appName: { setting: true },
        bundleId: { setting: true },
        teamId: { setting: true, primary: true },
        template: { setting: true, primary: true },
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
        keywords: ['ios', 'iphone', 'ipad', 'swift', 'swiftui', 'swiftdata', 'xcode', 'xcodegen', 'starter', 'scaffold'],
        homepage: 'https://developer.apple.com/xcode/swiftui/',
        defaultConfig,
        exampleConfigs: {
          example1: exampleNotes,
          example2: exampleTestFlight,
        },
      },
    };
  }

  override async refresh(parameters: Partial<IosAppConfig>): Promise<Partial<IosAppConfig> | null> {
    return parameters.directory && await exists(untildify(parameters.directory)) ? parameters : null;
  }

  override async create(plan: CreatePlan<IosAppConfig>): Promise<void> {
    const { appName, bundleId, teamId } = plan.desiredConfig;
    const template = plan.desiredConfig.template ?? 'notes';
    const directory = untildify(plan.desiredConfig.directory);
    const target = targetName(appName);
    const colors = TEMPLATE_COLORS[template];

    const files: Record<string, Buffer | string> = {
      '.gitignore': GITIGNORE,
      'project.yml': projectYml({ appName, bundleId, teamId }),
      ...prefix(target, swiftSources(template, appName)),
      ...prefix(path.join(target, 'Assets.xcassets'), assetCatalog(colors.to)),
      [path.join(target, 'Assets.xcassets', 'AppIcon.appiconset', 'AppIcon.png')]: appIconPng(colors.from, colors.to),
    };

    for (const [file, content] of Object.entries(files)) {
      await fs.mkdir(path.dirname(path.join(directory, file)), { recursive: true });
      await fs.writeFile(path.join(directory, file), content);
    }

    const $ = getPty();
    if ((await $.spawnSafe('command -v xcodegen', { interactive: true })).status !== SpawnStatus.SUCCESS) {
      await Utils.installViaPkgMgr('xcodegen', undefined, PackageManager.BREW);
      Utils.log('Installed XcodeGen with Homebrew: it makes the Xcode project from project.yml.');
    }

    await $.spawn('xcodegen generate', { cwd: directory, interactive: true });
    Utils.log(`Created ${target}.xcodeproj in ${directory}. Open it with \`open ${path.join(directory, `${target}.xcodeproj`)}\`.`);
  }

  // Never deletes the app: it holds the user's work.
  override async destroy(_plan: DestroyPlan<IosAppConfig>): Promise<void> {}
}

function prefix(folder: string, files: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(files).map(([file, content]) => [path.join(folder, file), content]));
}

async function exists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}
