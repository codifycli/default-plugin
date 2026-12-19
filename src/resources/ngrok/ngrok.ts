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
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { downloadFile } from '../../utils/download.js';
import { shellArg } from '../../utils/shell-escape.js';
import { AuthtokenParameter } from './authtoken-parameter.js';
import { configPaths, installKind, linuxDownloadUrl } from './ngrok-utils.js';

export const schema = z.object({
  authtoken: z.string()
    .describe('Your ngrok authtoken, from https://dashboard.ngrok.com/get-started/your-authtoken. ngrok needs it to open a tunnel. Saved with ngrok config add-authtoken.')
    .optional(),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/ngrok/README.md' })
  .describe('Installs ngrok, which gives an app running on your computer (localhost) a public HTTPS address for sharing it, demos and testing webhooks, and saves your ngrok authtoken.');

export type NgrokConfig = z.infer<typeof schema>;

const defaultConfig: Partial<NgrokConfig> = {
  authtoken: '<Replace me here!>',
}

const exampleAuthtoken: ExampleConfig = {
  title: 'ngrok signed in to your account',
  description: 'Install ngrok and save your authtoken from a Codify secret, so ngrok http 3000 works right away.',
  configs: [{
    type: 'ngrok',
    authtoken: '${{ secrets.user.NGROK_AUTHTOKEN }}',
  }],
}

const exampleWebhooks: ExampleConfig = {
  title: 'Node.js and ngrok for webhook testing',
  description: 'Install Node.js with nvm and ngrok, so a local server can receive webhooks from Stripe, GitHub or Slack while you build it.',
  configs: [
    { type: 'nvm', nodeVersions: ['lts'], global: 'lts' },
    { type: 'ngrok', authtoken: '${{ secrets.user.NGROK_AUTHTOKEN }}' },
  ],
}

export class NgrokResource extends Resource<NgrokConfig> {
  getSettings(): ResourceSettings<NgrokConfig> {
    return {
      id: 'ngrok',
      operatingSystems: [OS.Darwin, OS.Linux],
      requires: { macOS: ['homebrew'] },
      schema,
      parameterSettings: {
        authtoken: { stateful: new AuthtokenParameter(), order: 1, primary: true },
      },
      // Takes the authtoken out of ngrok.yml before ngrok goes
      destroy: { removeStatefulParametersFirst: true },
      registry: {
        category: ResourceCategory.UTILITIES,
        keywords: ['tunnel', 'localhost', 'webhooks', 'reverse-proxy', 'port-forwarding', 'share', 'https', 'expose'],
        homepage: 'https://ngrok.com',
        alternatives: ['tailscale'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleAuthtoken,
          example2: exampleWebhooks,
        },
      },
    }
  }

  override async refresh(): Promise<Partial<NgrokConfig> | null> {
    const { status } = await getPty().spawnSafe('ngrok version');
    return status === SpawnStatus.SUCCESS ? {} : null;
  }

  override async create(_plan: CreatePlan<NgrokConfig>): Promise<void> {
    if (Utils.isMacOS()) {
      await Utils.installViaPkgMgr('ngrok', { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW);
      return;
    }

    // ngrok's apt repository only covers Debian and Ubuntu: its tarball works on every distribution
    const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-ngrok-'));
    try {
      const archive = path.join(temporaryDir, 'ngrok.tgz');
      await downloadFile(linuxDownloadUrl(), archive);

      const $ = getPty();
      await $.spawn(`tar -xzf ${shellArg(archive)} -C ${shellArg(temporaryDir)} ngrok`);
      await $.spawn(`install -D -m 755 ${shellArg(path.join(temporaryDir, 'ngrok'))} /usr/local/bin/ngrok`, { requiresRoot: true });
    } finally {
      await fs.rm(temporaryDir, { recursive: true, force: true });
    }
  }

  override async destroy(_plan: DestroyPlan<NgrokConfig>): Promise<void> {
    const $ = getPty();
    const { status, data } = await $.spawnSafe('command -v ngrok', { interactive: true });
    const found = status === SpawnStatus.SUCCESS ? data.trim().split('\n').at(-1)!.trim() : '';
    if (!found.startsWith('/')) {
      return;
    }

    const realPath = await fs.realpath(found).catch(() => found);
    switch (installKind(realPath)) {
      case 'homebrew': {
        await Utils.uninstallViaPkgMgr('ngrok', { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW);
        break;
      }

      case 'release': {
        await $.spawn('rm -f /usr/local/bin/ngrok', { requiresRoot: true });
        Utils.log(`Keeping ngrok's config file (${configPaths()[0]}) and anything you added to it by hand.`);
        break;
      }

      default: {
        Utils.log(`Leaving ${realPath}: ngrok was installed there by something other than Codify (apt, snap...). Remove it the way you installed it.`);
      }
    }
  }
}
