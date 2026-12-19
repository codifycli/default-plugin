import { CreatePlan, DestroyPlan, ModifyPlan, ParameterChange, Resource, ResourceSettings, SpawnStatus, getPty, z } from '@codifycli/plugin-core';
import { RefreshContext } from '@codifycli/plugin-core/src/resource/resource.js';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';

import { announceSite, netlifySiteUrl } from '../../../utils/deploy-url.js';
import { redeploySchema, withRedeploy } from '../../../utils/redeploy.js';
import { quote } from '../../project-install/package-managers.js';
import { exampleDeployToNetlify, exampleNetlifyTeam } from '../examples.js';
import { NETLIFY_SITE_NAME_REGEX, createSiteCommand, deleteSiteCommand, deployCommand, getSiteCommand } from '../netlify-utils.js';

export const schema = z
  .object({
    siteName: z
      .string()
      .regex(NETLIFY_SITE_NAME_REGEX)
      .describe('Name of the Netlify site. It is served at https://<siteName>.netlify.app, so the name has to be free across all of Netlify. Lowercase letters, numbers and dashes, up to 63 characters.'),
    directory: z
      .string()
      .describe('The project directory to deploy from.'),
    publishDirectory: z
      .string()
      .optional()
      .describe('Folder the build writes the site to, relative to the directory (e.g. "dist" for Astro and Vite). Leave it out to use netlify.toml or what Netlify detects for the framework.'),
    team: z
      .string()
      .optional()
      .describe('Slug of the Netlify team to create the site in. Only needed when your account belongs to more than one team.'),

    redeploy: redeploySchema,
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/netlify/netlify-site/README.md' })
  .describe('Builds a website and deploys it to Netlify on a free netlify.app URL. It\'s deployed when the site doesn\'t exist yet, and on every apply with redeploy.');

export type NetlifySiteConfig = z.infer<typeof schema>;

const defaultConfig: Partial<NetlifySiteConfig> = {
  siteName: '<Replace me here!>',
  directory: '<Replace me here!>',
};

export class NetlifySiteResource extends Resource<NetlifySiteConfig> {
  getSettings(): ResourceSettings<NetlifySiteConfig> {
    return {
      id: 'netlify-site',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      dependencies: ['netlify', 'netlify-auth', 'git-repository', 'git-repositories', 'web-app', 'project-install', 'project-installs'],
      parameterSettings: {
        // Only the site on Netlify is tracked. The rest describes how to deploy it the first time.
        directory: { type: 'directory', setting: true },
        publishDirectory: { type: 'string', setting: true },
        team: { type: 'string', setting: true },
        redeploy: { type: 'boolean', canModify: true },
      },
      allowMultiple: {
        identifyingParameters: ['siteName'],
      },
      refreshInput: {
        requiredParameters: ['siteName'],
      },
      registry: {
        category: ResourceCategory.CLOUD_INFRASTRUCTURE,
        keywords: ['netlify', 'hosting', 'deploy', 'website', 'static-site'],
        homepage: 'https://docs.netlify.com/site-deploys/create-deploys/',
        alternatives: ['cloudflare-worker', 'vercel-project', 'github-pages'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleDeployToNetlify,
          example2: exampleNetlifyTeam,
        },
      },
    };
  }

  async refresh(
    parameters: Partial<NetlifySiteConfig>,
    context: RefreshContext<NetlifySiteConfig>,
  ): Promise<Partial<NetlifySiteConfig> | null> {
    const { siteName } = parameters;
    if (!siteName) {
      return null;
    }

    // Fails when the site doesn't exist, belongs to someone else, or the CLI isn't installed or logged in yet. A
    // deploy is planned in all of those cases and reports any real problem.
    const $ = getPty();
    const { status } = await $.spawnSafe(`(cd ${quote(os.homedir())} && ${getSiteCommand(siteName)})`);
    return withRedeploy(status === SpawnStatus.SUCCESS ? { siteName } : null, parameters.redeploy, context.commandType);
  }

  async create(plan: CreatePlan<NetlifySiteConfig>): Promise<void> {
    const { siteName, directory, publishDirectory, team } = plan.desiredConfig;
    if (!await isDirectory(directory)) {
      throw new Error(`netlify-site "${siteName}": ${directory} doesn't exist. Clone the project first, for example with a git-repository resource.`);
    }

    const $ = getPty();
    const { status, data } = await $.spawnSafe(createSiteCommand(siteName, team), { cwd: directory, interactive: true, stdin: true });
    if (status !== SpawnStatus.SUCCESS && !await siteExists(siteName)) {
      throw new Error(`netlify-site "${siteName}": the site couldn't be created. Site names are shared by everyone on Netlify, so the name may be taken; pick another siteName.\n${data}`);
    }

    // Runs the build the same way Netlify's servers do (framework detection, netlify.toml), then uploads the result.
    const deploy = await $.spawn(deployCommand(siteName, publishDirectory), { cwd: directory, interactive: true, stdin: true });
    announceSite('netlify-site', netlifySiteUrl(deploy.data));
  }

  // Only redeploy can change: the site exists, so this builds and deploys the folder again.
  async modify(pc: ParameterChange<NetlifySiteConfig>, plan: ModifyPlan<NetlifySiteConfig>): Promise<void> {
    if (pc.name === 'redeploy' && pc.newValue) {
      const { siteName, directory, publishDirectory } = plan.desiredConfig;
      if (!await isDirectory(directory)) {
        throw new Error(`netlify-site "${siteName}": ${directory} doesn't exist, so there is nothing to deploy again.`);
      }

      const { data } = await getPty().spawn(deployCommand(siteName, publishDirectory), { cwd: directory, interactive: true, stdin: true });
      announceSite('netlify-site', netlifySiteUrl(data));
    }
  }

  async destroy(plan: DestroyPlan<NetlifySiteConfig>): Promise<void> {
    const $ = getPty();
    // Deletes the site and its deploys on Netlify. The local folder stays.
    await $.spawn(deleteSiteCommand(plan.currentConfig.siteName), { cwd: os.homedir(), interactive: true });
  }
}

async function siteExists(name: string): Promise<boolean> {
  const { status } = await getPty().spawnSafe(getSiteCommand(name), { cwd: os.homedir(), interactive: true });
  return status === SpawnStatus.SUCCESS;
}

async function isDirectory(p: string): Promise<boolean> {
  try {
    return (await fs.stat(p)).isDirectory();
  } catch {
    return false;
  }
}
