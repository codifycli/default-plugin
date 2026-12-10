import { CreatePlan, DestroyPlan, Resource, ResourceSettings, SpawnStatus, getPty, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';

import { quote } from '../../project-install/package-managers.js';
import { exampleDeployToVercel, exampleVercelTeam } from '../examples.js';
import { VERCEL_PROJECT_NAME_REGEX, deleteProjectCommand, deployCommands, inspectProjectCommand } from '../vercel-utils.js';

export const schema = z
  .object({
    projectName: z
      .string()
      .regex(VERCEL_PROJECT_NAME_REGEX)
      .describe('Name of the Vercel project. The site is served at https://<projectName>.vercel.app when that name is free, otherwise Vercel adds a suffix. Lowercase letters, numbers, dots, underscores and dashes.'),
    directory: z
      .string()
      .describe('The project directory to deploy from.'),
    team: z
      .string()
      .optional()
      .describe('Slug of the Vercel team to deploy to. Leave it out to use your personal account.'),
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/vercel/vercel-project/README.md' })
  .describe('Deploys a website or app (Next.js, Astro, React and others) to Vercel on a free vercel.app URL. It\'s deployed once, when the project doesn\'t exist yet; ship later changes with vercel deploy --prod.');

export type VercelProjectConfig = z.infer<typeof schema>;

const defaultConfig: Partial<VercelProjectConfig> = {
  projectName: '<Replace me here!>',
  directory: '<Replace me here!>',
};

export class VercelProjectResource extends Resource<VercelProjectConfig> {
  getSettings(): ResourceSettings<VercelProjectConfig> {
    return {
      id: 'vercel-project',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      dependencies: ['vercel', 'vercel-auth', 'git-repository', 'git-repositories', 'project-install', 'project-installs'],
      parameterSettings: {
        // Only the project on Vercel is tracked. The folder is where the first deploy comes from.
        directory: { type: 'directory', setting: true },
        team: { type: 'string', setting: true },
      },
      allowMultiple: {
        identifyingParameters: ['projectName'],
      },
      refreshInput: {
        requiredParameters: ['projectName'],
      },
      registry: {
        category: ResourceCategory.CLOUD_INFRASTRUCTURE,
        keywords: ['vercel', 'hosting', 'deploy', 'nextjs', 'website'],
        homepage: 'https://vercel.com/docs/projects',
        alternatives: ['cloudflare-worker', 'netlify-site', 'github-pages'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleDeployToVercel,
          example2: exampleVercelTeam,
        },
      },
    };
  }

  async refresh(parameters: Partial<VercelProjectConfig>): Promise<Partial<VercelProjectConfig> | null> {
    const { projectName, team } = parameters;
    if (!projectName) {
      return null;
    }

    // Run outside the project so a .vercel link there doesn't change which account is asked.
    const $ = getPty();
    const { status } = await $.spawnSafe(`(cd ${quote(os.homedir())} && ${inspectProjectCommand(projectName, team)})`);
    return status === SpawnStatus.SUCCESS ? { projectName } : null;
  }

  async create(plan: CreatePlan<VercelProjectConfig>): Promise<void> {
    const { projectName, directory, team } = plan.desiredConfig;
    if (!await isDirectory(directory)) {
      throw new Error(`vercel-project "${projectName}": ${directory} doesn't exist. Clone the project first, for example with a git-repository resource.`);
    }

    const $ = getPty();
    const commands = deployCommands(projectName, team);

    // The project may already exist when the lookup during the plan failed (offline, not logged in yet). The link
    // and deploy that follow report any real problem.
    await $.spawnSafe(commands.create, { cwd: directory, interactive: true, stdin: true });
    await $.spawn(commands.link, { cwd: directory, interactive: true, stdin: true });
    // Vercel builds the project on its servers, so nothing is built locally.
    await $.spawn(commands.deploy, { cwd: directory, interactive: true, stdin: true });
  }

  async destroy(plan: DestroyPlan<VercelProjectConfig>): Promise<void> {
    const { projectName, team } = plan.currentConfig;
    const $ = getPty();
    // Deletes the project and its deployments on Vercel. The local folder stays.
    await $.spawn(deleteProjectCommand(projectName, team), { cwd: os.homedir(), interactive: true });
  }
}

async function isDirectory(p: string): Promise<boolean> {
  try {
    return (await fs.stat(p)).isDirectory();
  } catch {
    return false;
  }
}
