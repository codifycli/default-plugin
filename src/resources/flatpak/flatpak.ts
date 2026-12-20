import { CreatePlan, ExampleConfig, Resource, ResourceSettings, SpawnStatus, Utils, getPty, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory, ResourceConfig, ResourceOs } from '@codifycli/schemas';

import { FlatpakInstallParameter } from './install-parameter.js';
import { FlatpakRemotesParameter } from './remotes-parameter.js';

const APP_ID_REGEX = /^[A-Za-z][\w-]*(\.[A-Za-z_][\w-]*)+$/;
const REMOTE_NAME_REGEX = /^[\w.-]+$/;

export const schema = z.object({
  install: z.array(z.union([
    z.string().regex(APP_ID_REGEX).describe('An application id from Flathub, e.g. org.mozilla.firefox.'),
    z.object({
      id: z.string().regex(APP_ID_REGEX).describe('The application id, e.g. org.gnome.Epiphany.Devel.'),
      remote: z.string().regex(REMOTE_NAME_REGEX).optional().describe('The remote to install it from, e.g. gnome-nightly. Defaults to flathub.'),
    }),
  ])).optional().describe('Apps to install, by application id (find them on flathub.org, e.g. ["org.mozilla.firefox", "com.spotify.Client"]). An object picks another remote than Flathub.'),
  remotes: z.array(z.object({
    name: z.string().regex(REMOTE_NAME_REGEX).describe('The name the remote gets, e.g. gnome-nightly.'),
    url: z.string().min(1).describe('The .flatpakrepo file or repository URL, e.g. https://nightly.gnome.org/gnome-nightly.flatpakrepo.'),
  })).optional().describe('Remotes (app repositories) to add besides Flathub, which is added on its own when an app needs it.'),
  user: z.boolean().optional().describe('Install for the current user only (flatpak --user) instead of for every user of the machine. Needs no root password. Defaults to false.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/flatpak/README.md' })
  .describe('Installs Flatpak apps from Flathub (and other remotes) on Linux, and Flatpak itself if it\'s missing.');

export type FlatpakConfig = z.infer<typeof schema>;

const defaultConfig: Partial<FlatpakConfig & ResourceConfig> = {
  install: [],
  os: [ResourceOs.LINUX],
}

const exampleDesktopApps: ExampleConfig = {
  title: 'Install desktop apps from Flathub',
  description: 'Install a browser, a music player, a chat app and a code editor from Flathub on any Linux distribution.',
  configs: [{
    type: 'flatpak',
    os: ['linux'],
    install: ['org.mozilla.firefox', 'com.spotify.Client', 'com.discordapp.Discord', 'com.visualstudio.code'],
  }]
}

const exampleUserRemote: ExampleConfig = {
  title: 'Per-user apps with an extra remote',
  description: 'Install apps for your user only, without a root password, including a nightly build from the GNOME Nightly remote.',
  configs: [{
    type: 'flatpak',
    os: ['linux'],
    user: true,
    remotes: [{ name: 'gnome-nightly', url: 'https://nightly.gnome.org/gnome-nightly.flatpakrepo' }],
    install: [
      'org.gimp.GIMP',
      'org.videolan.VLC',
      { id: 'org.gnome.Epiphany.Devel', remote: 'gnome-nightly' },
    ],
  }]
}

export class FlatpakResource extends Resource<FlatpakConfig> {

  override getSettings(): ResourceSettings<FlatpakConfig> {
    return {
      id: 'flatpak',
      operatingSystems: [OS.Linux],
      schema,
      parameterSettings: {
        user: { type: 'boolean', default: false, setting: true },
        remotes: { stateful: new FlatpakRemotesParameter(), order: 1 },
        install: { stateful: new FlatpakInstallParameter(), order: 2, primary: true, destroyItems: true },
      },
      destroy: {
        // Flatpak comes with Fedora, Linux Mint, Pop!_OS and others, and their app stores depend on it: destroying
        // removes the apps, never Flatpak itself
        mode: 'itemsOnly',
        removeStatefulParametersFirst: true,
      },
      registry: {
        category: ResourceCategory.PACKAGE_MANAGERS,
        keywords: ['flathub', 'linux', 'apps', 'sandbox', 'desktop'],
        homepage: 'https://flatpak.org',
        alternatives: ['snap'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleDesktopApps,
          example2: exampleUserRemote,
        },
      },
    };
  }

  override async refresh(parameters: Partial<FlatpakConfig>): Promise<Partial<FlatpakConfig> | null> {
    const { status } = await getPty().spawnSafe('which flatpak');
    if (status === SpawnStatus.ERROR) {
      return null;
    }

    return parameters;
  }

  override async create(_plan: CreatePlan<FlatpakConfig>): Promise<void> {
    await Utils.installViaPkgMgr('flatpak');
    Utils.log('Installed Flatpak. Log out and back in once for Flatpak apps to show up in your app menu.');
  }

  override async destroy(): Promise<void> {
    // Never removed (destroy.mode is itemsOnly): only the apps are
  }
}
