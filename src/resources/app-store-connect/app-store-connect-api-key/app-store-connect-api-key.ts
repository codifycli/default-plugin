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
  untildify,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { shellArg } from '../../../utils/shell-escape.js';
import {
  API_KEY_DOCS,
  ApiKey,
  AppStoreConnectClient,
  ENROLL_PAGE,
  ISSUER_ID_REGEX,
  KEYS_PAGE,
  KEY_ID_REGEX,
  KEY_INFO_FILE,
  PRIVATE_KEYS_DIR,
  keyFilePath,
  keyIdFromFileName,
  keyInfoJson,
  listFiles,
  pickDownloadedKey,
  readSavedKey,
} from '../asc-api.js';
import { exampleTestFlightSetup } from '../examples.js';

export const schema = z
  .object({
    keyPath: z
      .string()
      .optional()
      .describe('A .p8 key you already downloaded (e.g. ~/Downloads/AuthKey_AB12CD34EF.p8). Leave it out to be walked through making one: Codify opens App Store Connect and picks up the download.'),
    keyId: z
      .string()
      .regex(KEY_ID_REGEX)
      .optional()
      .describe('The 10 character Key ID. Only needed when the .p8 file was renamed: Codify reads it from the AuthKey_<KEY ID>.p8 file name.'),
    issuerId: z
      .string()
      .regex(ISSUER_ID_REGEX)
      .optional()
      .describe('Your team\'s Issuer ID, shown at the top of Users and Access > Integrations in App Store Connect (e.g. 57246542-96fe-1a63-e053-0824d011072a). Codify asks for it in the terminal when it\'s left out.'),
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/app-store-connect/app-store-connect-api-key/README.md' })
  .describe('Sets up an App Store Connect API key so fastlane and Xcode can sign apps and upload builds to TestFlight without your Apple ID password or 2FA. Walks you through creating the key in App Store Connect, picks up the downloaded .p8, checks it with Apple and saves it in ~/.appstoreconnect. macOS only.');

export type AppStoreConnectApiKeyConfig = z.infer<typeof schema>;

const exampleExistingKey: ExampleConfig = {
  title: 'Use a key you already have',
  description: 'Saves an App Store Connect API key you downloaded before, checks it with Apple, and makes it the key fastlane and Xcode use.',
  configs: [{
    type: 'app-store-connect-api-key',
    keyPath: '~/Downloads/AuthKey_AB12CD34EF.p8',
    issuerId: '57246542-96fe-1a63-e053-0824d011072a',
    os: ['macOS'],
  }],
};

export class AppStoreConnectApiKeyResource extends Resource<AppStoreConnectApiKeyConfig> {
  getSettings(): ResourceSettings<AppStoreConnectApiKeyConfig> {
    return {
      id: 'app-store-connect-api-key',
      operatingSystems: [OS.Darwin],
      schema,
      parameterSettings: {
        // Only used to set the key up: the saved key is what's tracked
        keyPath: { type: 'file', setting: true },
        keyId: { setting: true },
        issuerId: { setting: true, primary: true },
      },
      import: {
        disabled: true,
      },
      registry: {
        category: ResourceCategory.MOBILE_DEVELOPMENT,
        keywords: ['app-store', 'testflight', 'ios', 'api-key', 'p8', 'fastlane', 'apple'],
        homepage: API_KEY_DOCS,
        defaultConfig: {},
        exampleConfigs: {
          example1: exampleTestFlightSetup,
          example2: exampleExistingKey,
        },
      },
    };
  }

  async refresh(): Promise<Partial<AppStoreConnectApiKeyConfig> | null> {
    const saved = await readSavedKey();
    if (!saved) {
      return null;
    }

    // A revoked key, or one whose role was too low, is set up again. Offline, the saved key counts.
    const result = await (await AppStoreConnectClient.fromKey(saved)).check();
    return result === 'ok' || result === 'unreachable' ? {} : null;
  }

  async create(plan: CreatePlan<AppStoreConnectApiKeyConfig>): Promise<void> {
    const { keyPath, issuerId } = plan.desiredConfig;
    const downloads = path.join(os.homedir(), 'Downloads');
    const since = Date.now() - 1000;
    const guided = !keyPath;

    if (guided) {
      await getPty().spawnSafe(`open ${shellArg(KEYS_PAGE)}`);
    }

    let problem = '';
    let askIssuer = !issuerId;
    let issuer = issuerId;
    for (;;) {
      if (guided) {
        await CodifyCliSender.requestPressKeyToContinuePrompt(instructions(problem));
      } else if (problem) {
        throw new Error(problem);
      }

      let candidate: string;
      let keyId: null | string;
      if (guided) {
        const name = pickDownloadedKey(await listFiles(downloads), since);
        if (!name) {
          problem = `No new AuthKey_<KEY ID>.p8 in ${downloads} yet. Click Download next to the key in App Store Connect first.`;
          continue;
        }

        candidate = path.join(downloads, name);
        keyId = keyIdFromFileName(name);
      } else {
        candidate = untildify(keyPath!);
        keyId = plan.desiredConfig.keyId ?? keyIdFromFileName(path.basename(candidate));
        if (!keyId) {
          throw new Error(`Can't tell the Key ID from the file name ${path.basename(candidate)}. Set keyId to the 10 character ID App Store Connect shows next to the key.`);
        }
      }

      if (askIssuer || !issuer) {
        issuer = await askIssuerId();
      }

      const key: ApiKey = { issuerId: issuer, keyId: keyId!, keyPath: candidate };
      const result = await (await AppStoreConnectClient.fromKey(key)).check();
      if (result === 'unauthorized') {
        problem = `Apple refused key ${keyId} with Issuer ID ${issuer}. Check that you copied the Issuer ID from the top of the Integrations page. A team that only just requested API access may still be waiting for Apple to approve it.`;
        askIssuer = true;
        continue;
      }

      if (result === 'role-too-low') {
        problem = `Key ${keyId} works, but its role can't manage bundle IDs or sign apps. Generate a new key with the Admin role and download it (a key's role can't be changed).`;
        continue;
      }

      if (result === 'unreachable') {
        problem = 'Codify couldn\'t reach App Store Connect to check the key. Check your internet connection.';
        continue;
      }

      await this.save(key, guided);
      return;
    }
  }

  async destroy(): Promise<void> {
    const saved = await readSavedKey();
    await fs.rm(KEY_INFO_FILE, { force: true });
    if (saved && path.dirname(saved.keyPath) === PRIVATE_KEYS_DIR) {
      await fs.rm(saved.keyPath, { force: true });
    }

    Utils.log(`Deleted the saved App Store Connect API key${saved ? ` ${saved.keyId}` : ''}. It still works for anyone who has a copy: revoke it in App Store Connect under Users and Access > Integrations (${KEYS_PAGE}).`);
  }

  private async save(key: ApiKey, movedFromDownloads: boolean): Promise<void> {
    await fs.mkdir(PRIVATE_KEYS_DIR, { mode: 0o700, recursive: true });
    const destination = keyFilePath(key.keyId);
    if (path.resolve(key.keyPath) !== destination) {
      await fs.copyFile(key.keyPath, destination);
    }

    await fs.chmod(destination, 0o600);
    await fs.writeFile(KEY_INFO_FILE, keyInfoJson({ ...key, keyPath: destination }), { mode: 0o600 });

    // The key can sign and upload apps for the whole team: don't leave a copy in Downloads
    if (movedFromDownloads) {
      await fs.rm(key.keyPath, { force: true });
    }

    Utils.log(`Saved App Store Connect API key ${key.keyId} to ${destination}${movedFromDownloads ? ' (moved from Downloads)' : ''}. Back it up somewhere safe: Apple only lets you download it once.`);
  }
}

/** Asks for the Issuer ID in the terminal, until it looks like one. */
async function askIssuerId(): Promise<string> {
  const $ = getPty();
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data, status } = await $.spawnSafe(
      `printf '%s' ${shellArg(`${chalk.bold('Paste the Issuer ID')} from the top of the Integrations page: `)} >&2; read -r codify_issuer; printf '%s' "$codify_issuer"`,
      { stdin: true },
    );
    const value = (status === SpawnStatus.SUCCESS ? data : '').trim().split(/\s+/).pop() ?? '';
    if (ISSUER_ID_REGEX.test(value.toLowerCase())) {
      return value.toLowerCase();
    }
  }

  throw new Error('No Issuer ID was entered. It looks like 57246542-96fe-1a63-e053-0824d011072a and is shown at the top of Users and Access > Integrations in App Store Connect. Set issuerId in the config to skip the question.');
}

function instructions(problem: string): string {
  return [
    ...(problem ? [chalk.redBright(problem), ''] : []),
    chalk.bold('Create an App Store Connect API key'),
    'App Store Connect is open in your browser at Users and Access > Integrations. Only the Account Holder or an Admin can do this.',
    '  1. No "Generate API Key" button? The Account Holder clicks "Request Access" first and accepts the terms. Apple',
    '     reviews the request; the button shows up once it\'s approved.',
    '  2. Under Team Keys, click "Generate API Key" (or + when you already have keys).',
    '  3. Name it (e.g. Codify) and pick the Admin role: Xcode needs it to sign your app. Click Generate.',
    '  4. Click Download next to the new key. Apple only lets you do this once. Codify picks up the',
    '     AuthKey_<KEY ID>.p8 file from your Downloads folder.',
    '  5. Copy the Issuer ID from the top of the page. Codify asks for it next.',
    '',
    `Not on the Apple Developer Program yet ($99 a year)? Enroll first: ${chalk.underline(ENROLL_PAGE)}`,
    `Apple's guide: ${chalk.underline(API_KEY_DOCS)}`,
    '',
    chalk.underline(KEYS_PAGE),
    '',
    'Press any key once the key is downloaded.',
  ].join('\n');
}
