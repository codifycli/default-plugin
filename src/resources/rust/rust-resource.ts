import {
  ApplyNotes,
  CodifyCliSender,
  ExampleConfig,
  getPty,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { CargoPackagesParameter } from './cargo-packages-parameter.js';
import { requiresOnLinux, requiresOnMacOS } from '../../utils/requires.js';
import { runInstallScript } from '../../utils/download.js';

const schema = z
  .object({
    cargoPackages: z
      .array(z.string())
      .describe('Command line tools to install with cargo install (e.g. ["ripgrep", "bat@0.24.0"]). Add @version to pin a version.')
      .optional(),
  })
  .describe('Installs Rust and cargo with rustup, the official installer, and installs command line tools with cargo install (e.g. ripgrep, bat, fd-find).');

export type RustConfig = z.infer<typeof schema>;

const defaultConfig: Partial<RustConfig> = {
  cargoPackages: [],
};

const exampleBasic: ExampleConfig = {
  title: 'Install Rust with common CLI tools',
  description: 'Install Rust via rustup and add widely-used CLI tools built with Rust.',
  configs: [
    {
      type: 'rust',
      cargoPackages: ['ripgrep', 'bat', 'fd-find'],
    },
  ],
};

const examplePinned: ExampleConfig = {
  title: 'Install Rust with pinned package versions',
  description: 'Install Rust via rustup and pin specific crate versions for reproducible tooling.',
  configs: [
    {
      type: 'rust',
      cargoPackages: ['ripgrep@14.1.0', 'bat@0.24.0'],
    },
  ],
};

export class RustResource extends Resource<RustConfig> {
  getSettings(): ResourceSettings<RustConfig> {
    return {
      id: 'rust',
      requires: [...requiresOnMacOS('xcode-tools'), ...requiresOnLinux('curl')],
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        cargoPackages: { stateful: new CargoPackagesParameter(), order: 1, primary: true, destroyItems: true },
      },
      destroy: {
        removeStatefulParametersFirst: true,
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['rustup', 'cargo', 'toolchain'],
        homepage: 'https://www.rust-lang.org',
        defaultConfig,
        exampleConfigs: {
          example1: exampleBasic,
          example2: examplePinned,
        },
      },
    };
  }

  async refresh(): Promise<Partial<RustConfig> | null> {
    const $ = getPty();
    const { status } = await $.spawnSafe('rustup --version');
    return status === SpawnStatus.SUCCESS ? {} : null;
  }

  async create(): Promise<void> {
    await runInstallScript('https://sh.rustup.rs', { args: ['-y'], interactive: true });

    CodifyCliSender.sendApplyNote(ApplyNotes.NEW_SHELL_REQUIRED);
  }

  async destroy(): Promise<void> {
    const $ = getPty();
    await $.spawn('rustup self uninstall -y', { interactive: true });

    CodifyCliSender.sendApplyNote(ApplyNotes.NEW_SHELL_REQUIRED);
  }
}
