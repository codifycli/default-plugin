import { ExampleConfig, ResourceSettings, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { BrowserConfig, BrowserDefinition, BrowserResource } from '../browser-resource.js';

const schema = z
  .object({})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/browsers/brave-browser/README.md' })
  .describe('Installs the Brave web browser, a Chromium based browser that blocks ads and trackers, on macOS (Homebrew cask), Windows (winget) and Linux (Brave\'s repository on Debian, Ubuntu, Fedora and RHEL; the official .deb unpacked on Arch).');

const APT_URL = 'https://brave-browser-apt-release.s3.brave.com';
const KEY_PATH = '/usr/share/keyrings/brave-browser-archive-keyring.gpg';

// https://brave.com/linux/
const BRAVE: BrowserDefinition = {
  name: 'Brave',
  macOS: { app: 'Brave Browser.app', cask: 'brave-browser' },
  linux: {
    commands: ['brave-browser', 'brave-browser-stable', 'brave'],
    architectures: ['amd64', 'arm64'],
    apt: {
      kind: 'repository',
      package: 'brave-browser',
      host: 'brave-browser-apt-release.s3.brave.com',
      keyUrl: `${APT_URL}/brave-browser-archive-keyring.gpg`,
      keyPath: KEY_PATH,
      sourcesPath: '/etc/apt/sources.list.d/brave-browser-release.sources',
      sources: `Types: deb
URIs: ${APT_URL}
Suites: stable
Components: main
Architectures: amd64 arm64
Signed-By: ${KEY_PATH}
`,
    },
    dnf: {
      package: 'brave-browser',
      repository: {
        path: '/etc/yum.repos.d/brave-browser.repo',
        content: `[brave-browser]
name=Brave Browser
enabled=1
gpgcheck=1
gpgkey=https://brave-browser-rpm-release.s3.brave.com/brave-core.asc
baseurl=https://brave-browser-rpm-release.s3.brave.com/$basearch
`,
      },
    },
    pacman: {
      kind: 'vendor-deb',
      aurPackages: ['brave-bin'],
      icon: 'brave-browser',
      installDir: '/opt/brave.com/brave',
      package: 'brave-browser',
      repo: { component: 'main', suite: 'stable', url: APT_URL },
    },
    repositoryFiles: ['/etc/apt/sources.list.d/brave-browser.list', '/etc/default/brave-browser'],
  },
  windows: {
    wingetId: 'Brave.Brave',
    exes: [
      { root: 'programFiles', path: 'BraveSoftware\\Brave-Browser\\Application\\brave.exe' },
      { root: 'programFilesX86', path: 'BraveSoftware\\Brave-Browser\\Application\\brave.exe' },
      { root: 'localAppData', path: 'BraveSoftware\\Brave-Browser\\Application\\brave.exe' },
    ],
  },
};

const exampleBrave: ExampleConfig = {
  title: 'Brave',
  description: 'Install Brave on a Mac or a Linux machine, with updates from Brave\'s own repository on Debian, Ubuntu and Fedora.',
  configs: [{ type: 'brave-browser' }],
};

const exampleChromiumBrowsers: ExampleConfig = {
  title: 'Brave next to Chrome',
  description: 'Keep Chrome for work accounts and use Brave, which blocks ads and trackers, for everything else.',
  configs: [
    { type: 'google-chrome' },
    { type: 'brave-browser' },
  ],
};

export class BraveBrowserResource extends BrowserResource {
  protected readonly browser = BRAVE;

  getSettings(): ResourceSettings<BrowserConfig> {
    return {
      id: 'brave-browser',
      operatingSystems: [OS.Darwin, OS.Linux, OS.Windows],
      requires: { macOS: ['homebrew'] },
      schema,
      registry: {
        category: ResourceCategory.UTILITIES,
        keywords: ['browser', 'brave', 'chromium', 'privacy', 'ad-blocker', 'web'],
        homepage: 'https://brave.com',
        alternatives: ['microsoft-edge', 'vivaldi'],
        defaultConfig: {},
        exampleConfigs: {
          example1: exampleBrave,
          example2: exampleChromiumBrowsers,
        },
      },
    };
  }
}
