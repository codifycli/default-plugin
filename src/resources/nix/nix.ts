import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  FileUtils,
  Resource,
  ResourceSettings,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { runInstallScript } from '../../utils/download.js';
import { NixPackagesParameter } from './packages-parameter.js';
import { NIX_BIN, NIX_INSTALLER_BIN, installArgs } from './nix-utils.js';

export const schema = z.object({
  packages: z.array(z.string()).optional()
    .describe('Packages to install into your Nix profile with nix profile install, e.g. ["ripgrep", "nodejs_22"]. A bare name comes from nixpkgs (https://search.nixos.org/packages); a flake reference like "github:numtide/treefmt#default" installs from that flake.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/nix/README.md' })
  .describe('Installs the Nix package manager with the Determinate Nix Installer (flakes turned on, a clean uninstall) and installs packages from nixpkgs or any flake into your profile.');

export type NixConfig = z.infer<typeof schema>;

const defaultConfig: Partial<NixConfig> = {
  packages: [],
}

const exampleBasic: ExampleConfig = {
  title: 'Nix with a few command line tools',
  description: 'Install Nix and put ripgrep, jq and fd from nixpkgs into your profile.',
  configs: [{
    type: 'nix',
    packages: ['ripgrep', 'jq', 'fd'],
  }]
}

const exampleDevShells: ExampleConfig = {
  title: 'Per project dev shells with direnv',
  description: 'Install Nix with nix-direnv and direnv, so a project\'s flake.nix shell loads by itself when you cd into it.',
  configs: [
    { type: 'nix', packages: ['nix-direnv'] },
    { type: 'direnv', trustedDirectories: ['~/projects'] },
    {
      type: 'file',
      path: '~/.config/direnv/lib/nix-direnv.sh',
      contents: 'source $HOME/.nix-profile/share/nix-direnv/direnvrc\n',
      dependsOn: ['nix'],
    },
  ]
}

export class NixResource extends Resource<NixConfig> {
  getSettings(): ResourceSettings<NixConfig> {
    return {
      id: 'nix',
      requires: { linux: ['curl'] },
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        packages: { stateful: new NixPackagesParameter(), primary: true, destroyItems: true },
      },
      registry: {
        category: ResourceCategory.PACKAGE_MANAGERS,
        keywords: ['nixpkgs', 'flakes', 'determinate', 'nix-shell', 'reproducible', 'devshell'],
        homepage: 'https://nixos.org',
        alternatives: ['homebrew'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleBasic,
          example2: exampleDevShells,
        },
      },
    };
  }

  override async refresh(): Promise<Partial<NixConfig> | null> {
    if (!(await FileUtils.fileExists(NIX_BIN))) {
      return null;
    }

    return {};
  }

  override async create(_plan: CreatePlan<NixConfig>): Promise<void> {
    const hasSystemd = Utils.isLinux() ? await FileUtils.dirExists('/run/systemd/system') : true;
    if (Utils.isLinux() && !hasSystemd) {
      Utils.log('This system has no systemd, so Nix is installed without its daemon: only root and users who can sudo can use it.');
    }

    // The installer creates the /nix volume (macOS) or folder, the nix-daemon service and the nixbld users, and adds
    // Nix to the shell startup files in /etc (bashrc, zshrc, profile.d)
    await runInstallScript('https://install.determinate.systems/nix', {
      args: installArgs(Utils.isLinux(), hasSystemd),
      requiresRoot: true,
    });
  }

  override async destroy(_plan: DestroyPlan<NixConfig>): Promise<void> {
    if (!(await FileUtils.fileExists(NIX_INSTALLER_BIN))) {
      throw new Error('Nix was not installed with the Determinate Nix Installer (there is no /nix/nix-installer), so Codify can\'t uninstall it. Follow https://nix.dev/manual/nix/latest/installation/uninstall to remove it by hand.');
    }

    // Removes /nix (the store with every package), the daemon, the build users and the lines in /etc's shell files
    await getPty().spawn(`${NIX_INSTALLER_BIN} uninstall --no-confirm`, { requiresRoot: true });
  }
}
