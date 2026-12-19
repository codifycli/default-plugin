import { describe, expect, it } from 'vitest';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { SpawnStatus } from '@codifycli/plugin-core';
import * as path from 'node:path';

// Saves a real notarytool profile, so it needs an App Store Connect API key (macOS only):
// NOTARY_KEY_PATH=~/AuthKey_X.p8 NOTARY_KEY_ID=X NOTARY_ISSUER=uuid npx vitest test/apple-notarization/notarytool-profile.test.ts
//
// developer-id-certificate has no integration test: it waits for you to download a certificate from the Apple
// Developer site. Check it by hand with `codify install developer-id-certificate`.
const keyPath = process.env.NOTARY_KEY_PATH;
const keyId = process.env.NOTARY_KEY_ID;
const issuer = process.env.NOTARY_ISSUER;

describe('notarytool-profile', () => {
  const pluginPath = path.resolve('./src/index.ts');
  const profile = `codify-test-${Date.now()}`;

  it.skipIf(process.platform !== 'darwin' || !keyPath || !keyId)('Can save and delete a profile', { timeout: 300_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      { type: 'notarytool-profile', profile, keyPath, keyId, issuer },
    ], {
      validateApply: async () => {
        const { status } = await testSpawn(`xcrun notarytool history --keychain-profile ${profile}`);
        expect(status).toBe(SpawnStatus.SUCCESS);
      },
      validateDestroy: async () => {
        const { data } = await testSpawn(`xcrun notarytool history --keychain-profile ${profile} 2>&1`);
        expect(data).toContain('No Keychain password item found');
      },
    });
  });
});
