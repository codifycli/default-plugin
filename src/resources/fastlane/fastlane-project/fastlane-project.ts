import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  Utils,
  getPty,
  untildify,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import path from 'node:path';

import { BUNDLE_ID_REGEX } from '../../app-store-connect/app-store-connect-app/app-store-connect-app.js';
import { exampleTestFlightSetup } from '../../app-store-connect/examples.js';
import { exampleFirebaseDistribution } from '../../firebase/examples.js';
import { PACKAGE_NAME_REGEX, PROJECT_ID_REGEX } from '../../firebase/firebase-utils.js';
import { assertRubyForFastlane } from '../fastlane-utils.js';
import {
  ANDROID_LANE,
  AndroidLaneConfig,
  FastlaneTarget,
  IOS_LANE,
  IosLaneConfig,
  NEW_FASTFILE,
  NEW_GEMFILE,
  conflictingLanes,
  fastfileBlock,
  fastlaneTargets,
  gemfileBlock,
  outsideBlock,
  pluginfileBlock,
  readBlockConfig,
  removeBlock,
  upsertBlock,
} from './fastfile.js';

export const schema = z
  .object({
    directory: z
      .string()
      .describe('The app\'s project folder: the one with the .xcodeproj (iOS), gradlew (Android) or pubspec.yaml (Flutter).'),
    flutter: z
      .boolean()
      .optional()
      .describe('A Flutter project: fastlane goes in its ios/ and android/ folders, and the lanes build with flutter first. Defaults to false.'),
    ios: z
      .object({
        bundleId: z.string().regex(BUNDLE_ID_REGEX).describe('The app\'s bundle ID (e.g. com.yourname.notes). The lane sets it on the app target, so it matches the app in App Store Connect.'),
        teamId: z.string().regex(/^[\dA-Z]{10}$/).describe('Your 10 character Apple Developer Team ID, under Membership details on developer.apple.com/account (e.g. AB12CD34EF).'),
        scheme: z.string().optional().describe('The Xcode scheme to build. Defaults to the project\'s name, and Runner for Flutter.'),
        target: z.string().optional().describe('The app target whose signing and bundle ID the lane sets. Defaults to the scheme.'),
        project: z.string().optional().describe('The Xcode project, relative to the folder (e.g. "Notes.xcodeproj"). Found automatically when there is only one.'),
      })
      .optional()
      .describe('Adds an `ios testflight` lane that builds the app, signs it with Xcode\'s automatic signing and uploads it to TestFlight. Needs app-store-connect-api-key and the app in App Store Connect (app-store-connect-app). macOS only.'),
    android: z
      .object({
        packageName: z.string().regex(PACKAGE_NAME_REGEX).describe('The app\'s package name, the applicationId in app/build.gradle(.kts) (e.g. com.yourname.notes).'),
        firebaseProjectId: z.string().regex(PROJECT_ID_REGEX).describe('The Firebase project the app is registered in (see firebase-app).'),
        testers: z.array(z.string().regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)).optional().describe('Emails of the people who get each build (e.g. ["you@example.com"]). Firebase invites them the first time.'),
        groups: z.array(z.string().regex(/^[\da-z-]+$/)).optional().describe('Firebase App Distribution tester groups to send builds to, by alias (e.g. ["qa-team"]).'),
        gradleModule: z.string().regex(/^[\w-]+$/).optional().describe('The Gradle module of the app. Defaults to app.'),
        buildType: z.enum(['debug', 'release']).optional().describe('Which APK to send. debug is signed with Android\'s debug key, so it installs without setting up signing. release needs a signing config in the project. Defaults to debug, and to release for Flutter, whose new projects sign release builds with the debug key.'),
      })
      .optional()
      .describe('Adds an `android firebase` lane that builds an APK and sends it to your testers with Firebase App Distribution. Needs firebase-auth and the app in a Firebase project (firebase-app).'),
  })
  .superRefine((config, ctx) => {
    if (!config.ios && !config.android) {
      ctx.addIssue({ code: 'custom', message: 'Set ios, android or both: they are the lanes fastlane-project adds' });
    }
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/fastlane/fastlane-project/README.md' })
  .describe('Adds fastlane to an iOS, Android or Flutter project with lanes that ship a build to testers: `ios testflight` uploads to TestFlight with Xcode\'s automatic signing, `android firebase` sends an APK with Firebase App Distribution. Writes the Gemfile, Pluginfile and Fastfile (your own lanes stay) and installs fastlane with Bundler. Needs Ruby 3.3 or newer. Set ios, android or both.');

export type FastlaneProjectConfig = z.infer<typeof schema>;

const defaultConfig: Partial<FastlaneProjectConfig> = {
  directory: '<Replace me here!>',
};

export class FastlaneProjectResource extends Resource<FastlaneProjectConfig> {
  getSettings(): ResourceSettings<FastlaneProjectConfig> {
    return {
      id: 'fastlane-project',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      dependencies: [
        'rbenv', 'mise-tool', 'asdf-install', 'git-repository', 'git-repositories', 'ios-app', 'android-app', 'flutter-app',
        'app-store-connect-app', 'firebase-app',
      ],
      parameterSettings: {
        directory: { type: 'directory' },
        flutter: { type: 'boolean', canModify: true },
        ios: { canModify: true, primary: true },
        android: { canModify: true, primary: true },
      },
      allowMultiple: {
        identifyingParameters: ['directory'],
      },
      import: {
        disabled: true,
      },
      registry: {
        category: ResourceCategory.MOBILE_DEVELOPMENT,
        keywords: ['fastlane', 'testflight', 'firebase', 'app-distribution', 'ios', 'android', 'flutter', 'deploy', 'ci'],
        homepage: 'https://docs.fastlane.tools',
        defaultConfig,
        exampleConfigs: {
          example1: exampleTestFlightSetup,
          example2: exampleFirebaseDistribution,
        },
      },
    };
  }

  async refresh(parameters: Partial<FastlaneProjectConfig>): Promise<Partial<FastlaneProjectConfig> | null> {
    if (!parameters.directory) {
      return null;
    }

    const root = untildify(parameters.directory);
    const flutter = parameters.flutter ?? false;
    const result: Partial<FastlaneProjectConfig> = { directory: parameters.directory, ...(parameters.flutter === undefined ? {} : { flutter }) };
    let found = false;

    for (const subfolder of flutter ? ['ios', 'android'] : ['']) {
      const folder = path.join(root, subfolder);
      const block = readBlockConfig(await readText(path.join(folder, 'fastlane', 'Fastfile')));
      if (!block || !(await exists(path.join(folder, 'Gemfile.lock')))) {
        continue;
      }

      found = true;
      if (block.ios) result.ios = block.ios;
      if (block.android) result.android = block.android;
    }

    return found ? result : null;
  }

  async create(plan: CreatePlan<FastlaneProjectConfig>): Promise<void> {
    await this.write(plan.desiredConfig);
  }

  async modify(pc: ParameterChange<FastlaneProjectConfig>, plan: ModifyPlan<FastlaneProjectConfig>): Promise<void> {
    // One write covers every changed parameter. Folders that no longer get lanes (Flutter ios/ or android/) are cleaned up.
    const desired = new Set(fastlaneTargets(plan.desiredConfig).map((t) => t.subfolder));
    for (const { subfolder } of fastlaneTargets(plan.currentConfig)) {
      if (!desired.has(subfolder)) {
        await this.clean(path.join(untildify(plan.currentConfig.directory), subfolder));
      }
    }

    await this.write(plan.desiredConfig);
  }

  async destroy(plan: DestroyPlan<FastlaneProjectConfig>): Promise<void> {
    for (const { subfolder } of fastlaneTargets(plan.currentConfig)) {
      await this.clean(path.join(untildify(plan.currentConfig.directory), subfolder));
    }
  }

  private async write(config: FastlaneProjectConfig): Promise<void> {
    const root = untildify(config.directory);
    if (!(await exists(root))) {
      throw new Error(`fastlane-project: ${root} doesn't exist. Clone or create the app first (git-repository, ios-app, android-app or flutter-app).`);
    }

    for (const { subfolder, target } of fastlaneTargets(config as { android?: AndroidLaneConfig; flutter?: boolean; ios?: IosLaneConfig })) {
      const folder = path.join(root, subfolder);
      if (!(await exists(folder))) {
        throw new Error(`fastlane-project: ${folder} doesn't exist. Is ${root} a Flutter project with ${subfolder === 'ios' ? 'iOS' : 'Android'} support?`);
      }

      await this.writeFolder(folder, target);
    }
  }

  private async writeFolder(folder: string, target: FastlaneTarget): Promise<void> {
    await assertRubyForFastlane(folder);
    const fastlaneDir = path.join(folder, 'fastlane');
    await fs.mkdir(fastlaneDir, { recursive: true });

    const fastfilePath = path.join(fastlaneDir, 'Fastfile');
    const fastfile = await readText(fastfilePath);
    const conflicts = conflictingLanes(fastfile, target);
    if (conflicts.length > 0) {
      throw new Error(`fastlane-project: ${fastfilePath} already has ${conflicts.map((l) => `a "${l}" lane`).join(' and ')}. Codify adds lanes with ${conflicts.length > 1 ? 'these names' : 'that name'} (${[target.ios ? `ios ${IOS_LANE}` : '', target.android ? `android ${ANDROID_LANE}` : ''].filter(Boolean).join(', ')}): rename yours first.`);
    }

    await fs.writeFile(fastfilePath, upsertBlock(fastfile || NEW_FASTFILE, fastfileBlock(target)));

    const gemfilePath = path.join(folder, 'Gemfile');
    const gemfile = await readText(gemfilePath);
    await writeBlock(gemfilePath, gemfile || NEW_GEMFILE, gemfileBlock(gemfile));

    const pluginfilePath = path.join(fastlaneDir, 'Pluginfile');
    const pluginfile = await readText(pluginfilePath);
    if (target.android) {
      await writeBlock(pluginfilePath, pluginfile, pluginfileBlock(pluginfile));
    } else if (pluginfile) {
      await writeOrDelete(pluginfilePath, removeBlock(pluginfile));
    }

    Utils.log(`Added fastlane to ${folder}: the ${[target.ios ? `ios ${IOS_LANE}` : '', target.android ? `android ${ANDROID_LANE}` : ''].filter(Boolean).join(' and ')} lane${target.ios && target.android ? 's' : ''} in fastlane/Fastfile, and fastlane in the Gemfile. Commit them with Gemfile.lock.`);
    await getPty().spawn('bundle install', { cwd: folder, interactive: true });
  }

  private async clean(folder: string): Promise<void> {
    const fastlaneDir = path.join(folder, 'fastlane');
    for (const file of [path.join(fastlaneDir, 'Fastfile'), path.join(fastlaneDir, 'Pluginfile'), path.join(folder, 'Gemfile')]) {
      const content = await readText(file);
      if (content) {
        await writeOrDelete(file, removeBlock(content));
      }
    }

    // fastlane/ is only removed when nothing of yours is left in it
    const remaining = await fs.readdir(fastlaneDir).catch(() => null);
    if (remaining && remaining.length === 0) {
      await fs.rmdir(fastlaneDir);
    }

    Utils.log(`Removed the lanes and the fastlane entries Codify added in ${folder}. Lanes of your own were kept.`);
  }
}

async function writeBlock(file: string, content: string, block: string): Promise<void> {
  // Nothing to add (it's all in the user's part already): drop an old block, keep the rest
  await (block ? fs.writeFile(file, upsertBlock(content, block)) : writeOrDelete(file, removeBlock(content)));
}

/** Writes the file, or deletes it when only what Codify wrote in the first place is left. */
async function writeOrDelete(file: string, content: string): Promise<void> {
  const leftover = outsideBlock(content).replace(NEW_GEMFILE, '').replace(NEW_FASTFILE, '').trim();
  if (leftover === '') {
    await fs.rm(file, { force: true });
    if (path.basename(file) === 'Gemfile') {
      await fs.rm(`${file}.lock`, { force: true });
    }

    return;
  }

  await fs.writeFile(file, content);
}

async function readText(file: string): Promise<string> {
  try {
    return await fs.readFile(file, 'utf8');
  } catch {
    return '';
  }
}

async function exists(file: string): Promise<boolean> {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}
