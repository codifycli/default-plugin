import {
  ExampleConfig,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  PackageManager,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { versionsArraySchema } from '../../utils/version-aliases.js';
import { XcodesSelectedParameter } from './selected-parameter.js';
import { XcodeVersionsParameter } from './xcode-versions-parameter.js';
import { requiresOnMacOS } from '../../utils/requires.js';

const schema = z
  .object({
    xcodeVersions: versionsArraySchema(['latest'], 'Xcode versions to install (e.g. ["16.2", "15.4"]).')
      .optional(),
    selected: z
      .string()
      .describe('Xcode version to make active (xcodes select), e.g. "16.2". Must be one of xcodeVersions. "latest" selects the newest installed version.')
      .optional(),
    appleId: z
      .string()
      .optional()
      .describe('Apple ID email to sign in with when downloading Xcode. Without it, xcodes asks for your Apple ID during the first install.'),
    appleIdPassword: z
      .string()
      .optional()
      .describe('Password for appleId. Needed together with appleId to install without prompts. Use a secret reference, e.g. ${{ secrets.user.APPLE_ID_PASSWORD }}.'),
    acceptLicense: z
      .boolean()
      .optional()
      .describe('Accept the Xcode license after selecting a version (sudo xcodebuild -license accept). Only used when selected is set. Defaults to true.'),
  })
  .describe('Installs several Xcode versions side by side with the xcodes CLI and selects the active one. macOS only.');

export type XcodesConfig = z.infer<typeof schema>;

const defaultConfig: Partial<XcodesConfig> = {
  xcodeVersions: [],
};

const exampleStandardSetup: ExampleConfig = {
  title: 'Install a specific Xcode version',
  description: 'Install xcodes and a specific Xcode release, setting it as the active version, a common setup for iOS teams standardising on a single Xcode version.',
  configs: [{
    type: 'xcodes',
    xcodeVersions: ['15.4'],
    selected: '15.4',
    os: ['macOS'],
  }],
};

const exampleMultiVersion: ExampleConfig = {
  title: 'Install multiple Xcode versions',
  description: 'Install several Xcode versions side by side and set the latest stable release as active. Useful when supporting multiple iOS SDK targets.',
  configs: [{
    type: 'xcodes',
    xcodeVersions: ['14.3.1', '15.4'],
    selected: '15.4',
    os: ['macOS'],
  }],
};

export class XcodesResource extends Resource<XcodesConfig> {
  getSettings(): ResourceSettings<XcodesConfig> {
    return {
      id: 'xcodes',
      requires: requiresOnMacOS('homebrew'),
      operatingSystems: [OS.Darwin],
      schema,
      parameterSettings: {
        xcodeVersions: { stateful: new XcodeVersionsParameter(), order: 1, primary: true, destroyItems: true },
        selected: { stateful: new XcodesSelectedParameter(), order: 2, primary: true },
        appleId: { type: 'string', setting: true, primary: true },
        appleIdPassword: { type: 'string', setting: true, isSensitive: true, primary: true },
        acceptLicense: { type: 'boolean', setting: true, default: true },
      },
      registry: {
        category: ResourceCategory.MOBILE_DEVELOPMENT,
        keywords: ['xcode', 'ios', 'apple'],
        homepage: 'https://github.com/XcodesOrg/xcodes',
        defaultConfig,
        exampleConfigs: {
          example1: exampleStandardSetup,
          example2: exampleMultiVersion,
        },
      },
    };
  }

  override async refresh(): Promise<Partial<XcodesConfig> | null> {
    const $ = getPty();
    const { status } = await $.spawnSafe('which xcodes');
    return status === SpawnStatus.SUCCESS ? {} : null;
  }

  override async create(): Promise<void> {
    await Utils.installViaPkgMgr('xcodes', undefined, PackageManager.BREW);
  }

  override async destroy(): Promise<void> {
    await Utils.uninstallViaPkgMgr('xcodes', undefined, PackageManager.BREW);
  }
}
