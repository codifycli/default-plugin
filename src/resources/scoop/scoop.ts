import {
  ApplyNotes,
  CodifyCliSender,
  ExampleConfig,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory, ResourceOs } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { downloadFile } from '../../utils/download.js';
import { ScoopAppsParameter } from './apps-parameter.js';
import { ScoopBucketsParameter } from './buckets-parameter.js';
import {
  APP_REGEX,
  BUCKET_NAME_REGEX,
  SCOOP_INSTALL_SCRIPT_URL,
  SCOOP_PS1,
  installScoopCommand,
  uninstallScoopCommand,
} from './scoop-utils.js';

const bucketSchema = z.union([
  z.string().regex(BUCKET_NAME_REGEX).describe('A known bucket by name (scoop bucket known lists them), e.g. extras.'),
  z.object({
    name: z.string().regex(BUCKET_NAME_REGEX).describe('The name to add the bucket under, e.g. my-tools.'),
    url: z.string().min(1).describe('The git repository of the bucket, e.g. https://github.com/me/scoop-bucket.'),
  }).describe('A bucket of your own, by name and git url.'),
]).describe('A bucket: a known one by name, or { name, url } for any other.');

export const schema = z.object({
  buckets: z.array(bucketSchema).optional()
    .describe('Buckets (app repositories) to add, e.g. ["extras", "nerd-fonts"]. main is added with Scoop itself.'),
  apps: z.array(z.string().regex(APP_REGEX).describe('An app, e.g. git, extras/vscode or nodejs@20.11.0.')).optional()
    .describe('Apps to install, by name, optionally with their bucket (extras/vscode) or a version (nodejs@20.11.0), e.g. ["git", "7zip", "extras/vscode"].'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/scoop/README.md' })
  .describe('Installs Scoop, a command line installer for Windows that installs apps in your user folder without administrator rights, and its buckets and apps.');

export type ScoopConfig = z.infer<typeof schema>;

const defaultConfig: Partial<ScoopConfig> = {
  buckets: [],
  apps: [],
};

const exampleCliTools: ExampleConfig = {
  title: 'Command line tools with Scoop',
  description: 'Install Scoop with git, ripgrep, fzf and jq, all in your user folder without administrator rights.',
  configs: [{
    type: 'scoop',
    os: [ResourceOs.WINDOWS],
    apps: ['git', 'ripgrep', 'fzf', 'jq'],
  }],
};

const exampleBuckets: ExampleConfig = {
  title: 'Apps and fonts from extra buckets',
  description: 'Add the extras and nerd-fonts buckets, then install VS Code, Windows Terminal and a Nerd Font from them.',
  configs: [{
    type: 'scoop',
    os: [ResourceOs.WINDOWS],
    buckets: ['extras', 'nerd-fonts'],
    apps: ['git', 'extras/vscode', 'extras/windows-terminal', 'nerd-fonts/JetBrainsMono-NF'],
  }],
};

export class ScoopResource extends Resource<ScoopConfig> {
  getSettings(): ResourceSettings<ScoopConfig> {
    return {
      id: 'scoop',
      operatingSystems: [OS.Windows],
      schema,
      parameterSettings: {
        buckets: { stateful: new ScoopBucketsParameter(), order: 1, primary: true, destroyItems: true },
        apps: { stateful: new ScoopAppsParameter(), order: 2, primary: true, destroyItems: true },
      },
      registry: {
        category: ResourceCategory.PACKAGE_MANAGERS,
        keywords: ['windows', 'package-manager', 'buckets', 'portable', 'command-line', 'apps'],
        homepage: 'https://scoop.sh',
        alternatives: ['winget'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleCliTools,
          example2: exampleBuckets,
        },
      },
    };
  }

  override async refresh(parameters: Partial<ScoopConfig>): Promise<Partial<ScoopConfig> | null> {
    const { status } = await getPty().spawnSafe(`if (-not (Test-Path -LiteralPath ${SCOOP_PS1})) { exit 1 }`);
    return status === SpawnStatus.SUCCESS ? parameters : null;
  }

  /** Scoop's own install script, as the user: Scoop installs to %USERPROFILE%\scoop and adds its shims to the user Path */
  override async create(): Promise<void> {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-scoop-'));
    try {
      const script = path.join(dir, 'install.ps1');
      await downloadFile(SCOOP_INSTALL_SCRIPT_URL, script);
      await getPty().spawn(installScoopCommand(script));
    } finally {
      await fs.rm(dir, { force: true, recursive: true });
    }

    Utils.log('Installed Scoop in your user folder (%USERPROFILE%\\scoop) and added its shims folder to your Path.');
    CodifyCliSender.sendApplyNote(ApplyNotes.NEW_POWERSHELL_REQUIRED, 'scoop');
  }

  /** Removes every app Scoop installed, its buckets and Scoop itself. Data the apps persist is kept */
  override async destroy(): Promise<void> {
    await getPty().spawn(uninstallScoopCommand(), { interactive: true });
    Utils.log('Uninstalled Scoop with every app it installed. Data the apps kept in scoop\\persist stays.');
  }
}
