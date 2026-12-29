import { ExampleConfig, ResourceSettings, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { BrowserConfig, BrowserDefinition, BrowserResource } from '../browser-resource.js';

const schema = z
  .object({})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/browsers/microsoft-edge/README.md' })
  .describe('Installs the Microsoft Edge web browser on macOS (Homebrew cask), Windows (winget) and Linux on x86_64 (Microsoft\'s package on Debian, Ubuntu, Fedora and RHEL; the official .deb unpacked on Arch).');

const REPO = { component: 'main', suite: 'stable', url: 'https://packages.microsoft.com/repos/edge' };

const EDGE: BrowserDefinition = {
  name: 'Microsoft Edge',
  macOS: { app: 'Microsoft Edge.app', cask: 'microsoft-edge' },
  linux: {
    commands: ['microsoft-edge-stable', 'microsoft-edge'],
    // Microsoft only builds Edge for Linux on x86_64
    architectures: ['amd64'],
    apt: { kind: 'vendor-deb', package: 'microsoft-edge-stable', repo: REPO },
    dnf: {
      package: 'microsoft-edge-stable',
      repository: {
        path: '/etc/yum.repos.d/microsoft-edge.repo',
        content: `[microsoft-edge]
name=microsoft-edge
baseurl=https://packages.microsoft.com/yumrepos/edge/
enabled=1
gpgcheck=1
gpgkey=https://packages.microsoft.com/keys/microsoft.asc
`,
      },
    },
    pacman: {
      kind: 'vendor-deb',
      aurPackages: ['microsoft-edge-stable-bin'],
      icon: 'microsoft-edge',
      installDir: '/opt/microsoft/msedge',
      package: 'microsoft-edge-stable',
      repo: REPO,
    },
    repositoryFiles: [
      '/etc/apt/sources.list.d/microsoft-edge.list',
      '/etc/apt/sources.list.d/microsoft-edge.sources',
      '/usr/share/keyrings/microsoft-edge.gpg',
      '/etc/default/microsoft-edge',
    ],
  },
  windows: {
    wingetId: 'Microsoft.Edge',
    exes: [
      { root: 'programFilesX86', path: 'Microsoft\\Edge\\Application\\msedge.exe' },
      { root: 'programFiles', path: 'Microsoft\\Edge\\Application\\msedge.exe' },
    ],
    partOfWindows: true,
  },
};

const exampleEdge: ExampleConfig = {
  title: 'Microsoft Edge',
  description: 'Install Edge on a Mac or a Linux machine, for Microsoft 365 work accounts or to test sites in the browser most Windows users have.',
  configs: [{ type: 'microsoft-edge' }],
};

const exampleTesting: ExampleConfig = {
  title: 'Every major browser for testing',
  description: 'Install Chrome, Firefox and Edge to check a web app in the browsers most visitors use.',
  configs: [
    { type: 'google-chrome' },
    { type: 'firefox' },
    { type: 'microsoft-edge' },
  ],
};

export class MicrosoftEdgeResource extends BrowserResource {
  protected readonly browser = EDGE;

  getSettings(): ResourceSettings<BrowserConfig> {
    return {
      id: 'microsoft-edge',
      operatingSystems: [OS.Darwin, OS.Linux, OS.Windows],
      requires: { macOS: ['homebrew'] },
      schema,
      registry: {
        category: ResourceCategory.UTILITIES,
        keywords: ['browser', 'edge', 'microsoft', 'chromium', 'web'],
        homepage: 'https://www.microsoft.com/edge',
        alternatives: ['vivaldi'],
        defaultConfig: {},
        exampleConfigs: {
          example1: exampleEdge,
          example2: exampleTesting,
        },
      },
    };
  }
}
