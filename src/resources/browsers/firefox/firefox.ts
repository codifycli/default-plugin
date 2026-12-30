import { ExampleConfig, ResourceSettings, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { BrowserConfig, BrowserDefinition, BrowserResource } from '../browser-resource.js';

const schema = z
  .object({})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/browsers/firefox/README.md' })
  .describe('Installs the Mozilla Firefox web browser on macOS (Homebrew cask), Windows (winget) and Linux (Mozilla\'s apt repository on Debian and Ubuntu, the distribution\'s package on Fedora, RHEL and Arch).');

const KEY_PATH = '/etc/apt/keyrings/packages.mozilla.org.asc';

const FIREFOX: BrowserDefinition = {
  name: 'Firefox',
  macOS: { app: 'Firefox.app', cask: 'firefox' },
  linux: {
    commands: ['firefox'],
    architectures: ['amd64', 'arm64'],
    // https://support.mozilla.org/kb/install-firefox-linux#w_install-firefox-deb-package-for-debian-based-distributions
    apt: {
      kind: 'repository',
      package: 'firefox',
      host: 'packages.mozilla.org',
      keyUrl: 'https://packages.mozilla.org/apt/repo-signing-key.gpg',
      keyPath: KEY_PATH,
      sourcesPath: '/etc/apt/sources.list.d/mozilla.sources',
      sources: `Types: deb
URIs: https://packages.mozilla.org/apt
Suites: mozilla
Components: main
Signed-By: ${KEY_PATH}
`,
      // Ubuntu's own firefox package only installs the snap
      preferences: {
        path: '/etc/apt/preferences.d/mozilla',
        content: `Package: *
Pin: origin packages.mozilla.org
Pin-Priority: 1000
`,
      },
    },
    dnf: { package: 'firefox' },
    pacman: { kind: 'package', package: 'firefox' },
    repositoryFiles: [],
  },
  windows: {
    wingetId: 'Mozilla.Firefox',
    exes: [
      { root: 'programFiles', path: 'Mozilla Firefox\\firefox.exe' },
      { root: 'programFilesX86', path: 'Mozilla Firefox\\firefox.exe' },
      { root: 'localAppData', path: 'Mozilla Firefox\\firefox.exe' },
    ],
  },
};

const exampleFirefox: ExampleConfig = {
  title: 'Firefox',
  description: 'Install Firefox on a Mac or a Linux machine. On Debian and Ubuntu it comes from Mozilla\'s own repository, so it updates with apt.',
  configs: [{ type: 'firefox' }],
};

const examplePrivacy: ExampleConfig = {
  title: 'Privacy focused browsers',
  description: 'Install Firefox for everyday browsing and Brave, which blocks ads and trackers out of the box.',
  configs: [
    { type: 'firefox' },
    { type: 'brave-browser' },
  ],
};

export class FirefoxResource extends BrowserResource {
  protected readonly browser = FIREFOX;

  getSettings(): ResourceSettings<BrowserConfig> {
    return {
      id: 'firefox',
      operatingSystems: [OS.Darwin, OS.Linux, OS.Windows],
      requires: { macOS: ['homebrew'] },
      schema,
      registry: {
        category: ResourceCategory.UTILITIES,
        keywords: ['browser', 'mozilla', 'gecko', 'web', 'devtools'],
        homepage: 'https://www.mozilla.org/firefox',
        alternatives: ['brave-browser', 'microsoft-edge', 'vivaldi'],
        defaultConfig: {},
        exampleConfigs: {
          example1: exampleFirefox,
          example2: examplePrivacy,
        },
      },
    };
  }
}
