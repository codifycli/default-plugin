import {
  ApplyNotes,
  CodifyCliSender,
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  FileUtils,
  PackageManager,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import path from 'node:path';

import { runInstallScript } from '../../utils/download.js';
import { BREW_FORMULA, INSTALL_SCRIPT_URL, RELEASES_URL, supabaseBinDir, versionFromTagUrl } from './supabase-utils.js';

export const schema = z.object({})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/supabase/README.md' })
  .describe('Installs the Supabase CLI, which runs the whole Supabase stack (Postgres, auth, storage, realtime, edge functions and the Studio dashboard) on your computer in Docker, and manages database migrations and deploys to a hosted Supabase project.');

export type SupabaseConfig = z.infer<typeof schema>;

const exampleLocalStack: ExampleConfig = {
  title: 'Supabase on your computer',
  description: 'Install Docker and the Supabase CLI, so supabase init and supabase start give you a local Postgres database, auth and the Studio dashboard to build against.',
  configs: [
    { type: 'docker' },
    { type: 'supabase', dependsOn: ['docker'] },
  ],
};

const exampleWebApp: ExampleConfig = {
  title: 'Supabase with Node.js for a web app',
  description: 'Install Node.js, Docker and the Supabase CLI for a Next.js or React app that talks to a local Supabase, and generate TypeScript types from the database with supabase gen types.',
  configs: [
    { type: 'node', version: 'lts' },
    { type: 'docker' },
    { type: 'supabase', dependsOn: ['docker'] },
  ],
};

export class SupabaseResource extends Resource<SupabaseConfig> {
  getSettings(): ResourceSettings<SupabaseConfig> {
    return {
      id: 'supabase',
      operatingSystems: [OS.Darwin, OS.Linux],
      requires: { macOS: ['homebrew'], linux: ['curl'] },
      // supabase start runs the stack in Docker, so Docker goes first when it's in the config
      dependencies: ['docker'],
      schema,
      registry: {
        category: ResourceCategory.DATABASES,
        keywords: ['postgres', 'postgresql', 'backend', 'baas', 'auth', 'edge-functions', 'migrations', 'local-development', 'firebase-alternative'],
        homepage: 'https://supabase.com/docs/guides/local-development/cli/getting-started',
        defaultConfig: {},
        exampleConfigs: {
          example1: exampleLocalStack,
          example2: exampleWebApp,
        },
      },
    };
  }

  override async refresh(): Promise<Partial<SupabaseConfig> | null> {
    const { status } = await getPty().spawnSafe('command -v supabase');
    if (status === SpawnStatus.SUCCESS) return {};

    // Installed by the script, but the shell hasn't picked up ~/.supabase/bin yet
    return await FileUtils.fileExists(path.join(supabaseBinDir(), 'supabase')) ? {} : null;
  }

  override async create(_plan: CreatePlan<SupabaseConfig>): Promise<void> {
    if (Utils.isMacOS()) {
      await Utils.installViaPkgMgr(BREW_FORMULA, undefined, PackageManager.BREW);
      return;
    }

    // Supabase publishes no apt or dnf repository. Its install script unpacks the CLI into ~/.supabase/bin; Codify adds
    // that to PATH itself (--no-modify-path) so it can take the line out again. The version is looked up here without
    // GitHub's API, which limits requests from shared IPs
    const binDir = supabaseBinDir();
    const version = await latestVersion();
    await runInstallScript(INSTALL_SCRIPT_URL, {
      shell: 'bash',
      args: ['--no-modify-path', ...(version ? ['--version', version] : [])],
    });

    Utils.log(`Adding ${binDir} to PATH in your shell startup file.`);
    await FileUtils.addPathToShellRc(binDir, false);
    process.env.PATH = `${binDir}:${process.env.PATH ?? ''}`;
    CodifyCliSender.sendApplyNote(ApplyNotes.NEW_SHELL_REQUIRED, 'supabase');
  }

  override async destroy(_plan: DestroyPlan<SupabaseConfig>): Promise<void> {
    const binDir = supabaseBinDir();
    if (Utils.isMacOS()) {
      // By name, so the core formula is removed too when that's the one installed
      await Utils.uninstallViaPkgMgr('supabase', undefined, PackageManager.BREW);
    }

    if (await FileUtils.dirExists(binDir)) {
      await fs.rm(binDir, { recursive: true, force: true });
      Utils.log(`Removing ${binDir} from PATH in your shell startup file.`);
      await FileUtils.removePathFromShellRc(binDir);
    }

    Utils.log('Kept your Supabase projects (their supabase folders) and the Docker containers and volumes of local stacks. Run supabase stop --no-backup in a project to delete its local database.');
  }
}

/** The newest release, from the page GitHub redirects releases/latest to. null lets the script look it up itself */
async function latestVersion(): Promise<null | string> {
  try {
    const response = await fetch(`${RELEASES_URL}/latest`, { redirect: 'manual' });
    return versionFromTagUrl(response.headers.get('location'));
  } catch {
    return null;
  }
}
