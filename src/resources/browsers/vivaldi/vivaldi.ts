import { ExampleConfig, ResourceSettings, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { BrowserConfig, BrowserDefinition, BrowserResource } from '../browser-resource.js';

const schema = z
  .object({})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/browsers/vivaldi/README.md' })
  .describe('Installs the Vivaldi web browser, a Chromium based browser with tab stacking and a built in mail client, on macOS (Homebrew cask), Windows (winget) and Linux (Vivaldi\'s package on Debian, Ubuntu, Fedora and RHEL; Arch\'s own package).');

const VIVALDI: BrowserDefinition = {
  name: 'Vivaldi',
  macOS: { app: 'Vivaldi.app', cask: 'vivaldi' },
  linux: {
    commands: ['vivaldi-stable', 'vivaldi'],
    architectures: ['amd64', 'arm64'],
    apt: {
      kind: 'vendor-deb',
      package: 'vivaldi-stable',
      repo: { component: 'main', suite: 'stable', url: 'https://repo.vivaldi.com/archive/deb' },
    },
    dnf: {
      package: 'vivaldi-stable',
      repository: {
        path: '/etc/yum.repos.d/vivaldi.repo',
        content: `[vivaldi]
name=vivaldi
enabled=1
baseurl=https://repo.vivaldi.com/archive/rpm/$basearch
gpgcheck=1
gpgkey=https://repo.vivaldi.com/archive/linux_signing_key.pub
`,
      },
    },
    pacman: { kind: 'package', package: 'vivaldi' },
    repositoryFiles: [
      '/etc/apt/sources.list.d/vivaldi.list',
      '/etc/apt/sources.list.d/vivaldi.sources',
      '/usr/share/keyrings/vivaldi-16BD9233.gpg',
      '/usr/share/keyrings/vivaldi-5220E3E9.gpg',
      '/etc/default/vivaldi',
    ],
  },
  windows: {
    wingetId: 'Vivaldi.Vivaldi',
    exes: [
      { root: 'localAppData', path: 'Vivaldi\\Application\\vivaldi.exe' },
      { root: 'programFiles', path: 'Vivaldi\\Application\\vivaldi.exe' },
    ],
  },
};

const exampleVivaldi: ExampleConfig = {
  title: 'Vivaldi',
  description: 'Install Vivaldi on a Mac or a Linux machine. On Debian, Ubuntu and Fedora it updates from Vivaldi\'s own repository.',
  configs: [{ type: 'vivaldi' }],
};

const exampleWithFirefox: ExampleConfig = {
  title: 'Vivaldi with Firefox as a backup',
  description: 'Use Vivaldi day to day and keep Firefox around for sites that only get tested in the big browsers.',
  configs: [
    { type: 'vivaldi' },
    { type: 'firefox' },
  ],
};

export class VivaldiResource extends BrowserResource {
  protected readonly browser = VIVALDI;

  getSettings(): ResourceSettings<BrowserConfig> {
    return {
      id: 'vivaldi',
      operatingSystems: [OS.Darwin, OS.Linux, OS.Windows],
      requires: { macOS: ['homebrew'] },
      schema,
      registry: {
        category: ResourceCategory.UTILITIES,
        keywords: ['browser', 'chromium', 'tabs', 'web'],
        homepage: 'https://vivaldi.com',
        defaultConfig: {},
        exampleConfigs: {
          example1: exampleVivaldi,
          example2: exampleWithFirefox,
        },
      },
    };
  }
}
