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
import { ToolchainOverridesParameter } from './toolchain-overrides-parameter.js';
import { runInstallScript } from '../../utils/download.js';

const schema = z
  .object({
    cargoPackages: z
      .array(z.string())
      .describe('Command line tools to install with cargo install (e.g. ["ripgrep", "bat@0.24.0"]). Add @version to pin a version.')
      .optional(),
    toolchainOverrides: z
      .array(z.object({
        directory: z.string().describe('The project folder (e.g. "~/projects/meetily"). It may not exist yet: the override applies once it does.'),
        toolchain: z.string().describe('The toolchain cargo and rustc use in that folder: a release ("1.99.1"), "stable", "beta" or "nightly", optionally dated ("nightly-2026-06-01").'),
      }).describe('One folder and the toolchain it builds with.'))
      .describe('Pin the Rust toolchain of project folders, the way rustup override set does. Use it when a project needs an older or a nightly Rust than your default; only those folders change.')
      .meta({ title: 'Toolchain overrides' })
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

const exampleOverride: ExampleConfig = {
  title: 'Build one project with an older Rust',
  description: 'Install Rust and pin a project folder to Rust 1.99.1, the version its CI uses, while every other folder keeps the latest stable.',
  configs: [
    {
      type: 'rust',
      toolchainOverrides: [{ directory: '~/projects/meetily', toolchain: '1.99.1' }],
    },
  ],
};

export class RustResource extends Resource<RustConfig> {
  getSettings(): ResourceSettings<RustConfig> {
    return {
      id: 'rust',
      requires: { macOS: ['xcode-tools'], linux: ['curl'] },
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        cargoPackages: { stateful: new CargoPackagesParameter(), order: 1, primary: true, destroyItems: true },
        toolchainOverrides: { stateful: new ToolchainOverridesParameter(), order: 2 },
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
          example2: exampleOverride,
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
