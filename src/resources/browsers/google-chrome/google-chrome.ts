import { ExampleConfig, ResourceSettings, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { BrowserConfig, BrowserDefinition, BrowserResource } from '../browser-resource.js';

const schema = z
  .object({})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/browsers/google-chrome/README.md' })
  .describe('Installs the Google Chrome web browser on macOS (Homebrew cask), Windows (winget) and Linux (Google\'s package on Debian, Ubuntu, Fedora and RHEL; the official .deb unpacked on Arch).');

const REPO = { component: 'main', suite: 'stable', url: 'https://dl.google.com/linux/chrome/deb' };

const CHROME: BrowserDefinition = {
  name: 'Google Chrome',
  macOS: { app: 'Google Chrome.app', cask: 'google-chrome' },
  linux: {
    commands: ['google-chrome-stable', 'google-chrome'],
    architectures: ['amd64', 'arm64'],
    apt: { kind: 'vendor-deb', package: 'google-chrome-stable', repo: REPO },
    dnf: {
      package: 'google-chrome-stable',
      repository: {
        path: '/etc/yum.repos.d/google-chrome.repo',
        content: `[google-chrome]
name=google-chrome
baseurl=https://dl.google.com/linux/chrome/rpm/stable/$basearch
enabled=1
gpgcheck=1
gpgkey=https://dl.google.com/linux/linux_signing_key.pub
`,
      },
    },
    pacman: {
      kind: 'vendor-deb',
      aurPackages: ['google-chrome'],
      icon: 'google-chrome',
      installDir: '/opt/google/chrome',
      package: 'google-chrome-stable',
      repo: REPO,
    },
    repositoryFiles: [
      '/etc/apt/sources.list.d/google-chrome.list',
      '/etc/apt/sources.list.d/google-chrome.sources',
      '/usr/share/keyrings/google-chrome.gpg',
      '/etc/default/google-chrome',
    ],
  },
  windows: {
    wingetId: 'Google.Chrome',
    exes: [
      { root: 'programFiles', path: 'Google\\Chrome\\Application\\chrome.exe' },
      { root: 'programFilesX86', path: 'Google\\Chrome\\Application\\chrome.exe' },
      { root: 'localAppData', path: 'Google\\Chrome\\Application\\chrome.exe' },
    ],
  },
};

const exampleChrome: ExampleConfig = {
  title: 'Google Chrome',
  description: 'Install Chrome on a Mac or a Linux machine, with updates coming from Google\'s own repository on Debian, Ubuntu and Fedora.',
  configs: [{ type: 'google-chrome' }],
};

const exampleCrossBrowser: ExampleConfig = {
  title: 'Browsers for cross browser testing',
  description: 'Install Chrome and Firefox side by side to check a web app in both engines.',
  configs: [
    { type: 'google-chrome' },
    { type: 'firefox' },
  ],
};

export class GoogleChromeResource extends BrowserResource {
  protected readonly browser = CHROME;

  getSettings(): ResourceSettings<BrowserConfig> {
    return {
      id: 'google-chrome',
      operatingSystems: [OS.Darwin, OS.Linux, OS.Windows],
      requires: { macOS: ['homebrew'] },
      schema,
      registry: {
        category: ResourceCategory.UTILITIES,
        keywords: ['browser', 'chrome', 'chromium', 'web', 'devtools'],
        homepage: 'https://www.google.com/chrome',
        alternatives: ['firefox', 'brave-browser', 'microsoft-edge', 'vivaldi'],
        defaultConfig: {},
        exampleConfigs: {
          example1: exampleChrome,
          example2: exampleCrossBrowser,
        },
      },
    };
  }
}
