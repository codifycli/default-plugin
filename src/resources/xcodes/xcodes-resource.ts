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
import { OS } from '@codifycli/schemas';

import { versionsArraySchema } from '../../utils/version-aliases.js';
import { XcodesSelectedParameter } from './selected-parameter.js';
import { XcodeVersionsParameter } from './xcode-versions-parameter.js';
import { requiresOnMacOS } from '../../utils/requires.js';

const schema = z
  .object({
    xcodeVersions: versionsArraySchema(['latest'], 'List of Xcode versions to install via xcodes (e.g. ["15.2", "14.3.1"]).')
      .optional(),
    selected: z
      .string()
      .describe(
        'The active Xcode version to select (e.g. "15.2"). ' +
        'Must be one of the installed xcodeVersions. Equivalent to running xcodes select. ' +
        'Use "latest" to select the newest installed Xcode version.'
      )
      .optional(),
    appleId: z
      .string()
      .optional()
      .describe(
        'Apple ID email used to authenticate with Apple servers when downloading Xcode. ' +
        'If omitted, xcodes will prompt interactively on first install.'
      ),
    appleIdPassword: z
      .string()
      .optional()
      .describe(
        'Apple ID password. Required alongside appleId for non-interactive installs.'
      ),
    acceptLicense: z
      .boolean()
      .optional()
      .describe(
        'Automatically accept the Xcode license agreement after selecting an Xcode version. ' +
        'Runs `sudo xcodebuild -license accept`. Only applies when `selected` is set. Defaults to true.'
      ),
  })
  .describe('Installs and switches between multiple Xcode versions with the xcodes CLI and selects the active Xcode. macOS only.');

export type XcodesConfig = z.infer<typeof schema>;

const defaultConfig: Partial<XcodesConfig> = {
  xcodeVersions: [],
};

const exampleStandardSetup: ExampleConfig = {
  title: 'Install a specific Xcode version',
  description: 'Install xcodes and a specific Xcode release, setting it as the active version — a common setup for iOS teams standardising on a single Xcode version.',
  configs: [{
    type: 'xcodes',
    xcodeVersions: ['15.4'],
    selected: '15.4',
    os: ['macOS'],
  }],
};

const exampleMultiVersion: ExampleConfig = {
  title: 'Install multiple Xcode versions',
  description: 'Install several Xcode versions side by side and set the latest stable release as active — useful when supporting multiple iOS SDK targets.',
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
      defaultConfig,
      exampleConfigs: {
        example1: exampleStandardSetup,
        example2: exampleMultiVersion,
      },
      operatingSystems: [OS.Darwin],
      schema,
      importAndDestroy: { destroyItemParameters: ['xcodeVersions'] },
      parameterSettings: {
        xcodeVersions: { stateful: new XcodeVersionsParameter(), order: 1 },
        selected: { stateful: new XcodesSelectedParameter(), order: 2 },
        appleId: { type: 'string', setting: true },
        appleIdPassword: { type: 'string', setting: true },
        acceptLicense: { type: 'boolean', setting: true, default: true },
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
