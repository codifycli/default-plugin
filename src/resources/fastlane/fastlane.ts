import {
  CreatePlan,
  ExampleConfig,
  PackageManager,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { assertRubyForFastlane } from './fastlane-utils.js';

export const schema = z
  .object({})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/fastlane/README.md' })
  .describe('Installs fastlane, the tool that automates building, signing and releasing iOS and Android apps (screenshots, TestFlight, Google Play, Firebase App Distribution). Homebrew on macOS, a Ruby gem on Linux (needs Ruby 3.3 or newer). Projects usually pin their own fastlane with Bundler: see fastlane-project.');

export type FastlaneConfig = z.infer<typeof schema>;

const exampleInstall: ExampleConfig = {
  title: 'Install fastlane',
  description: 'Installs the fastlane command, to run lanes or try `fastlane init` in a project.',
  configs: [{ type: 'fastlane' }],
};

const exampleLinux: ExampleConfig = {
  title: 'fastlane on Linux for Android builds',
  description: 'Installs Ruby with rbenv, then fastlane as a gem, for Android builds on a Linux machine.',
  configs: [
    { type: 'rbenv', rubyVersions: ['latest'], global: 'latest', os: ['linux'] },
    { type: 'fastlane', dependsOn: ['rbenv'], os: ['linux'] },
  ],
};

export class FastlaneResource extends Resource<FastlaneConfig> {
  getSettings(): ResourceSettings<FastlaneConfig> {
    return {
      id: 'fastlane',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      requires: { macOS: ['homebrew'] },
      dependencies: ['rbenv', 'mise-tool', 'asdf-install'],
      registry: {
        category: ResourceCategory.MOBILE_DEVELOPMENT,
        keywords: ['ios', 'android', 'testflight', 'app-store', 'google-play', 'release', 'ci', 'ruby'],
        homepage: 'https://fastlane.tools',
        exampleConfigs: {
          example1: exampleInstall,
          example2: exampleLinux,
        },
      },
    };
  }

  async refresh(): Promise<Partial<FastlaneConfig> | null> {
    const { status } = await getPty().spawnSafe('command -v fastlane');
    return status === SpawnStatus.SUCCESS ? {} : null;
  }

  async create(_plan: CreatePlan<FastlaneConfig>): Promise<void> {
    if (Utils.isMacOS()) {
      await Utils.installViaPkgMgr('fastlane', undefined, PackageManager.BREW);
      return;
    }

    // No distribution packages fastlane on Linux: it's a gem, installed for the Ruby the shell sets up (rbenv, mise)
    await assertRubyForFastlane();
    await getPty().spawn('gem install fastlane --no-document', { interactive: true });
    await getPty().spawnSafe('command -v rbenv >/dev/null && rbenv rehash', { interactive: true });
  }

  async destroy(): Promise<void> {
    if (Utils.isMacOS()) {
      await Utils.uninstallViaPkgMgr('fastlane', undefined, PackageManager.BREW);
      return;
    }

    await getPty().spawn('gem uninstall fastlane --all --executables --ignore-dependencies', { interactive: true });
  }
}
