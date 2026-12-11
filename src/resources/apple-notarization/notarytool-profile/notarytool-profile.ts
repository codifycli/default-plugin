import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import os from 'node:os';

import { requiresOnMacOS } from '../../../utils/requires.js';
import { shellArg } from '../../../utils/shell-escape.js';
import { exampleNotarizationSetup } from '../examples.js';
import { NOTARYTOOL_KEYCHAIN_SERVICE, notarytoolAccount, parseHistoryResult } from '../notarization-utils.js';

export const schema = z.object({
  profile: z
    .string()
    .regex(/^[\w.-]+$/)
    .describe('Name of the keychain profile, passed to notarytool as --keychain-profile (e.g. notarytool).'),
  appleId: z
    .string()
    .optional()
    .describe('Apple Account email used to notarize (e.g. ada@example.com). Goes with teamId; notarytool asks for an app-specific password in the terminal. Leave empty when using an App Store Connect API key.'),
  teamId: z
    .string()
    .regex(/^[\dA-Z]{10}$/)
    .optional()
    .describe('Your 10 character Apple Developer Team ID (e.g. AB12CD34EF). Needed with appleId.'),
  keyPath: z
    .string()
    .optional()
    .describe('Path of an App Store Connect API key (AuthKey_XXXXXXXXXX.p8), used instead of appleId. notarytool copies it into the keychain, so the file can be deleted afterwards.'),
  keyId: z
    .string()
    .optional()
    .describe('Key ID of the App Store Connect API key (e.g. 2X9R4HXF34). Needed with keyPath.'),
  issuer: z
    .string()
    .optional()
    .describe('Issuer ID of the App Store Connect API key, a UUID shown above the list of team keys. Leave empty for an individual key.'),
})
  .refine((config) => Boolean(config.appleId && config.teamId) !== Boolean(config.keyPath && config.keyId), {
    message: 'Set either appleId and teamId, or keyPath and keyId (an App Store Connect API key).',
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/apple-notarization/notarytool-profile/README.md' })
  .describe('Saves the credentials notarytool uses to notarize Mac apps in the keychain, as a named profile. Uses an Apple Account with an app-specific password (asked in the terminal), or an App Store Connect API key. Set either appleId and teamId, or keyPath and keyId. macOS only.');

export type NotarytoolProfileConfig = z.infer<typeof schema>;

const defaultConfig: Partial<NotarytoolProfileConfig> = {
  profile: 'notarytool',
  appleId: '<Replace me here!>',
  teamId: '<Replace me here!>',
};

const exampleApiKey: ExampleConfig = {
  title: 'Notarize with an App Store Connect API key',
  description: 'Saves a team API key as a profile, which suits build machines because it needs no password.',
  configs: [{
    type: 'notarytool-profile',
    profile: 'ci-notary',
    keyPath: '~/Downloads/AuthKey_2X9R4HXF34.p8',
    keyId: '2X9R4HXF34',
    issuer: '57246542-96fe-1a63-e053-0824d011072a',
    os: ['macOS'],
  }],
};

export class NotarytoolProfileResource extends Resource<NotarytoolProfileConfig> {
  getSettings(): ResourceSettings<NotarytoolProfileConfig> {
    return {
      id: 'notarytool-profile',
      operatingSystems: [OS.Darwin],
      schema,
      requires: requiresOnMacOS('xcode-tools'),
      dependencies: ['xcode-tools', 'xcodes'],
      // notarytool can't show what a profile holds, so these are only used to create it.
      parameterSettings: {
        appleId: { setting: true, primary: true },
        teamId: { setting: true, primary: true },
        keyPath: { type: 'directory', setting: true },
        keyId: { setting: true },
        issuer: { setting: true },
      },
      allowMultiple: {
        identifyingParameters: ['profile'],
      },
      import: {
        disabled: true,
      },
      registry: {
        category: ResourceCategory.MOBILE_DEVELOPMENT,
        keywords: ['notarization', 'notarize', 'xcrun', 'gatekeeper', 'app-store-connect', 'keychain', 'apple'],
        homepage: 'https://developer.apple.com/documentation/security/customizing-the-notarization-workflow',
        defaultConfig,
        exampleConfigs: {
          example1: exampleNotarizationSetup,
          example2: exampleApiKey,
        },
      },
    };
  }

  // notarytool has no command to list profiles: asking for the history checks that the profile exists and that Apple
  // still accepts it. A revoked password or key is planned again.
  async refresh(parameters: Partial<NotarytoolProfileConfig>): Promise<Partial<NotarytoolProfileConfig> | null> {
    const $ = getPty();
    const { data, status } = await $.spawnSafe(`xcrun notarytool history --keychain-profile ${shellArg(parameters.profile!)} --output-format json`);
    return parseHistoryResult(data, status === SpawnStatus.SUCCESS) === 'found'
      ? { profile: parameters.profile }
      : null;
  }

  async create(plan: CreatePlan<NotarytoolProfileConfig>): Promise<void> {
    const $ = getPty();
    const { profile, appleId, teamId, keyPath, keyId, issuer } = plan.desiredConfig;

    if (keyPath && keyId) {
      const key = keyPath.startsWith('~') ? keyPath.replace(/^~/, os.homedir()) : keyPath;
      await $.spawn(
        `xcrun notarytool store-credentials ${shellArg(profile)} --key ${shellArg(key)} --key-id ${shellArg(keyId)}${issuer ? ` --issuer ${shellArg(issuer)}` : ''}`,
        { interactive: true },
      );
      return;
    }

    // Without --password, notarytool asks for the app-specific password in the terminal.
    await $.spawn(
      `xcrun notarytool store-credentials ${shellArg(profile)} --apple-id ${shellArg(appleId!)} --team-id ${shellArg(teamId!)}`,
      { interactive: true, stdin: true },
    );
  }

  async destroy(plan: DestroyPlan<NotarytoolProfileConfig>): Promise<void> {
    const $ = getPty();
    const { profile } = plan.currentConfig;
    const { status } = await $.spawnSafe(`security delete-generic-password -s ${shellArg(NOTARYTOOL_KEYCHAIN_SERVICE)} -a ${shellArg(notarytoolAccount(profile))}`);
    if (status !== SpawnStatus.SUCCESS) {
      Utils.log(`Couldn't remove the notarytool profile "${profile}" from the keychain. Delete it in Keychain Access: search for ${NOTARYTOOL_KEYCHAIN_SERVICE} and delete the item for ${profile}.`);
    }
  }
}
