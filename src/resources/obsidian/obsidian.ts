import { ExampleConfig, ResourceSettings, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { githubApiHeaders } from '../../utils/github-api-headers.js';
import { WorkAppDefinition, WorkAppResource } from '../work-apps/work-app-resource.js';
import { obsidianDebUrl } from './obsidian-utils.js';
import { VaultsParameter } from './vaults-parameter.js';

const schema = z
  .object({
    vaults: z
      .array(z.string())
      .optional()
      .describe('Folders to open as Obsidian vaults (e.g. ["~/Documents/Notes"]). Each folder is created when missing and added to Obsidian\'s vault list; the first one opens when Obsidian starts. Removing a folder from the list keeps the folder and your notes.'),
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/obsidian/README.md' })
  .describe('Installs Obsidian, the Markdown note taking app, on macOS (Homebrew cask) and Linux (Obsidian\'s .deb on Debian and Ubuntu, the Arch package on Arch), and adds folders to it as vaults.');

export type ObsidianConfig = z.infer<typeof schema>;

/** Asks GitHub for Obsidian's newest release */
async function downloadUrl(): Promise<string> {
  let release: unknown = {};
  try {
    const response = await fetch('https://api.github.com/repos/obsidianmd/obsidian-releases/releases/latest', { headers: githubApiHeaders() });
    if (response.ok) {
      release = await response.json();
    }
  } catch {
    // obsidianDebUrl says what went wrong
  }

  return obsidianDebUrl(release);
}

const OBSIDIAN: WorkAppDefinition = {
  name: 'Obsidian',
  macOS: { app: 'Obsidian.app', cask: 'obsidian' },
  linux: {
    commands: ['obsidian'],
    packages: { deb: 'obsidian' },
    repositoryPackages: { pacman: 'obsidian' },
    downloadUrl,
    unsupportedMessage: 'Obsidian only makes a .deb package for Debian based systems (Ubuntu, Debian, Mint), and Arch has its own package. On Fedora and RHEL, install md.obsidian.Obsidian with the flatpak resource.',
    aptSources: [],
  },
};

const exampleVault: ExampleConfig = {
  title: 'Obsidian with a notes vault',
  description: 'Install Obsidian and open ~/Documents/Notes as a vault, so the app starts straight in your notes.',
  configs: [{ type: 'obsidian', vaults: ['~/Documents/Notes'] }],
};

const exampleSynced: ExampleConfig = {
  title: 'Obsidian vault synced between computers',
  description: 'Open a vault in Obsidian and keep the folder in sync with your other computer through Syncthing, with no cloud account.',
  configs: [
    { type: 'obsidian', vaults: ['~/Documents/Notes'] },
    { type: 'syncthing', launchAtStartup: true },
    {
      type: 'syncthing-folder',
      id: 'obsidian-notes',
      path: '~/Documents/Notes',
      devices: ['<Replace me here!>'],
      dependsOn: ['obsidian', 'syncthing'],
    },
  ],
};

export class ObsidianResource extends WorkAppResource<ObsidianConfig> {
  protected readonly app = OBSIDIAN;

  getSettings(): ResourceSettings<ObsidianConfig> {
    return {
      id: 'obsidian',
      operatingSystems: [OS.Darwin, OS.Linux],
      requires: { macOS: ['homebrew'] },
      destroy: { removeStatefulParametersFirst: true },
      schema,
      parameterSettings: {
        vaults: { stateful: new VaultsParameter(), order: 1, primary: true },
      },
      registry: {
        category: ResourceCategory.UTILITIES,
        keywords: ['notes', 'markdown', 'vault', 'knowledge-base', 'second-brain', 'zettelkasten', 'journal', 'pkm'],
        homepage: 'https://obsidian.md',
        defaultConfig: { vaults: [] },
        exampleConfigs: {
          example1: exampleVault,
          example2: exampleSynced,
        },
      },
    };
  }
}
