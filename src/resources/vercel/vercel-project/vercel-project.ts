import { CreatePlan, DestroyPlan, ModifyPlan, ParameterChange, Resource, ResourceSettings, SpawnStatus, getPty, z } from '@codifycli/plugin-core';
import { RefreshContext } from '@codifycli/plugin-core/src/resource/resource.js';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';

import { announceSite, vercelSiteUrl } from '../../../utils/deploy-url.js';
import { redeploySchema, withRedeploy } from '../../../utils/redeploy.js';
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

    redeploy: redeploySchema,
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/vercel/vercel-project/README.md' })
  .describe('Deploys a website or app (Next.js, Astro, React and others) to Vercel on a free vercel.app URL. It\'s deployed when the project doesn\'t exist yet, and on every apply with redeploy.');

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
      dependencies: ['vercel', 'vercel-auth', 'git-repository', 'git-repositories', 'web-app', 'project-install', 'project-installs'],
      parameterSettings: {
        // Only the project on Vercel is tracked. The folder is where the first deploy comes from.
        directory: { type: 'directory', setting: true },
        team: { type: 'string', setting: true },
        redeploy: { type: 'boolean', canModify: true },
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

  async refresh(
    parameters: Partial<VercelProjectConfig>,
    context: RefreshContext<VercelProjectConfig>,
  ): Promise<Partial<VercelProjectConfig> | null> {
    const { projectName, team } = parameters;
    if (!projectName) {
      return null;
    }

    // Run outside the project so a .vercel link there doesn't change which account is asked.
    const $ = getPty();
    const { status } = await $.spawnSafe(`(cd ${quote(os.homedir())} && ${inspectProjectCommand(projectName, team)})`);
    return withRedeploy(status === SpawnStatus.SUCCESS ? { projectName } : null, parameters.redeploy, context.commandType);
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
    await deploy(projectName, directory, team);
  }

  // Only redeploy can change: the project exists, so this deploys the folder to it again.
  async modify(pc: ParameterChange<VercelProjectConfig>, plan: ModifyPlan<VercelProjectConfig>): Promise<void> {
    if (pc.name === 'redeploy' && pc.newValue) {
      const { projectName, directory, team } = plan.desiredConfig;
      if (!await isDirectory(directory)) {
        throw new Error(`vercel-project "${projectName}": ${directory} doesn't exist, so there is nothing to deploy again.`);
      }

      await deploy(projectName, directory, team);
    }
  }

  async destroy(plan: DestroyPlan<VercelProjectConfig>): Promise<void> {
    const { projectName, team } = plan.currentConfig;
    const $ = getPty();
    // Deletes the project and its deployments on Vercel. The local folder stays.
    await $.spawn(deleteProjectCommand(projectName, team), { cwd: os.homedir(), interactive: true });
  }
}

/** Links the folder to the project (writes .vercel) and deploys it. Vercel builds it on its servers. */
async function deploy(projectName: string, directory: string, team?: string): Promise<void> {
  const $ = getPty();
  const commands = deployCommands(projectName, team);
  await $.spawn(commands.link, { cwd: directory, interactive: true, stdin: true });
  const { data } = await $.spawn(commands.deploy, { cwd: directory, interactive: true, stdin: true });
  announceSite('vercel-project', vercelSiteUrl(data));
}

async function isDirectory(p: string): Promise<boolean> {
  try {
    return (await fs.stat(p)).isDirectory();
  } catch {
    return false;
  }
}
