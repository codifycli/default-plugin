import chalk from 'chalk';
import { CodifyCliSender, CreatePlan, DestroyPlan, ModifyPlan, ParameterChange, Resource, ResourceSettings, SpawnStatus, Utils, getPty, z } from '@codifycli/plugin-core';
import { RefreshContext } from '@codifycli/plugin-core/src/resource/resource.js';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { announceSite, cloudflareSiteUrl } from '../../../utils/deploy-url.js';
import { redeploySchema, withRedeploy } from '../../../utils/redeploy.js';
import { ProjectFiles, quote, readProjectFiles, wrapCommand } from '../../project-install/package-managers.js';
import { exampleDeployExistingSite, exampleDeployNewSite } from '../examples.js';
import {
  OPENNEXT_BUILD_COMMAND,
  OPENNEXT_BUILD_DEPENDENCIES,
  OPENNEXT_DEPLOY_COMMAND,
  OPENNEXT_MIGRATE_COMMAND,
  SCAFFOLD_TEMPLATES,
  buildDeployCommand,
  buildScaffoldCommand,
  defaultBuildCommand,
  hasWranglerConfig,
  interpretDeploymentsList,
  NEXT_CONFIG_FILES,
  disableCacheComponents,
  isUnverifiedEmailError,
  hasNextConfig,
  isOpenNextProject,
  needsOpenNext,
  openNextPreinstallCommand,
  setWranglerName,
  today,
} from '../wrangler-utils.js';

export const schema = z
  .object({
    workerName: z
      .string()
      .regex(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/)
      .describe('Name of the Worker. The site is served at https://<workerName>.<your-subdomain>.workers.dev. Lowercase letters, numbers and dashes, up to 63 characters, and it can\'t start or end with a dash.'),
    directory: z
      .string()
      .describe('The project directory to deploy from.'),
    framework: z
      .enum(SCAFFOLD_TEMPLATES)
      .optional()
      .describe('Scaffold a new project with create-cloudflare when the directory doesn\'t exist yet. Use "static" for plain HTML, CSS and JavaScript with no build step. The worker starters have no framework and are written in TypeScript: "worker" (a fetch handler), "worker-api" (an OpenAPI REST API with Hono and chanfana), "worker-cron" (runs on a schedule), "worker-durable-object" (a Worker with a Durable Object) and "worker-workflow" (multi-step jobs that retry). Leave this out for existing projects.'),
    assets: z
      .string()
      .optional()
      .describe('Folder of static files to upload, relative to the directory (e.g. "./dist"). Only needed for plain static sites without a wrangler config.'),
    buildCommand: z
      .string()
      .optional()
      .describe('Command that builds the site before it is deployed, run in the directory. Defaults to the "build" script in package.json (run with the package manager the lockfile points to), if there is one. Set to "" to skip the build.'),
    accountId: z
      .string()
      .optional()
      .describe('Cloudflare account ID to deploy to. Only needed when your login can access more than one account.'),
    redeploy: redeploySchema,
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/cloudflare/cloudflare-worker/README.md' })
  .describe('Deploys a site or app to Cloudflare Workers on a free workers.dev URL. It\'s deployed when no Worker with this name exists, and on every apply with redeploy. A new account picks its workers.dev subdomain during the first deploy.');

export type CloudflareWorkerConfig = z.infer<typeof schema>;

const defaultConfig: Partial<CloudflareWorkerConfig> = {
  workerName: '<Replace me here!>',
  directory: '<Replace me here!>',
};

export class CloudflareWorkerResource extends Resource<CloudflareWorkerConfig> {
  getSettings(): ResourceSettings<CloudflareWorkerConfig> {
    return {
      id: 'cloudflare-worker',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      dependencies: ['wrangler', 'wrangler-auth', 'git-repository', 'git-repositories', 'web-app', 'project-install', 'project-installs'],
      parameterSettings: {
        // Only the Worker on Cloudflare is tracked. The rest describes how to deploy it the first time.
        directory: { type: 'directory', setting: true },
        framework: { type: 'string', setting: true },
        assets: { type: 'string', setting: true },
        buildCommand: { type: 'string', setting: true },
        accountId: { type: 'string', setting: true },
        redeploy: { type: 'boolean', canModify: true },
      },
      allowMultiple: {
        identifyingParameters: ['workerName'],
      },
      refreshInput: {
        requiredParameters: ['workerName'],
      },
      registry: {
        category: ResourceCategory.CLOUD_INFRASTRUCTURE,
        keywords: ['cloudflare', 'workers', 'serverless'],
        homepage: 'https://developers.cloudflare.com/workers/',
        defaultConfig,
        exampleConfigs: {
          example1: exampleDeployNewSite,
          example2: exampleDeployExistingSite,
        },
      },
    };
  }

  async refresh(
    parameters: Partial<CloudflareWorkerConfig>,
    context: RefreshContext<CloudflareWorkerConfig>,
  ): Promise<Partial<CloudflareWorkerConfig> | null> {
    const $ = getPty();
    const { workerName: name, directory, accountId } = parameters;
    if (!name) {
      return null;
    }

    // Run from the project so an account_id in its wrangler config is used, otherwise somewhere without a config.
    // The refresh shell ignores the env option and is shared between commands, so both go inline, in a subshell.
    const cwd = directory && await isDirectory(directory) ? directory : os.homedir();
    const accountPrefix = accountId ? `CLOUDFLARE_ACCOUNT_ID=${quote(accountId)} ` : '';
    const { data, status } = await $.spawnSafe(
      `(cd ${quote(cwd)} && ${accountPrefix}wrangler deployments list --name ${quote(name)} --json)`,
    );

    const lookup = interpretDeploymentsList(status === SpawnStatus.SUCCESS, data);
    if (lookup === 'multiple-accounts') {
      throw new Error(`cloudflare-worker "${name}": your Cloudflare login can access more than one account. Set accountId to the account to deploy to (run \`wrangler whoami\` to list them).`);
    }

    // 'unknown' is usually "not logged in yet" or "wrangler not installed yet" during the first plan. Deploying is
    // the right call then too: the deploy reports any real problem.
    return withRedeploy(lookup === 'exists' ? { workerName: name } : null, parameters.redeploy, context.commandType);
  }

  async create(plan: CreatePlan<CloudflareWorkerConfig>): Promise<void> {
    const { workerName: name, directory, framework } = plan.desiredConfig;
    const $ = getPty();

    if (!await isDirectory(directory)) {
      if (!framework) {
        throw new Error(`cloudflare-worker "${name}": ${directory} doesn't exist. Clone the project first (git-repository) or set framework to scaffold a new one.`);
      }

      const parent = path.dirname(directory);
      await fs.mkdir(parent, { recursive: true });
      // create-cloudflare and the framework CLIs it runs can ask questions, so the terminal is attached.
      await $.spawn(buildScaffoldCommand(path.basename(directory), framework), {
        cwd: parent,
        interactive: true,
        stdin: true,
      });
    }

    await this.deploy(plan.desiredConfig);
  }

  // Only redeploy can change: the Worker exists, so this deploys it again with the latest changes.
  async modify(pc: ParameterChange<CloudflareWorkerConfig>, plan: ModifyPlan<CloudflareWorkerConfig>): Promise<void> {
    if (pc.name === 'redeploy' && pc.newValue) {
      const { workerName: name, directory } = plan.desiredConfig;
      if (!await isDirectory(directory)) {
        throw new Error(`cloudflare-worker "${name}": ${directory} doesn't exist, so there is nothing to deploy again.`);
      }

      await this.deploy(plan.desiredConfig);
    }
  }

  private async deploy(config: CloudflareWorkerConfig): Promise<void> {
    const { workerName: name, directory, assets, buildCommand, accountId } = config;
    const $ = getPty();
    const env = accountEnv(accountId);

    let files = await readProjectFiles(directory);
    if (!files) {
      throw new Error(`cloudflare-worker "${name}": unable to read ${directory}.`);
    }

    if (needsOpenNext(files)) {
      await setUpOpenNext(directory, files, env);
      files = (await readProjectFiles(directory)) ?? files;
    }

    if (isOpenNextProject(files)) {
      await nameOpenNextWorker(name, directory);
      await turnOffCacheComponents(directory);
      const build = buildCommand ?? OPENNEXT_BUILD_COMMAND;
      if (build) {
        await $.spawn(wrapCommand(build, directory, 'npm', files), { interactive: true, env });
      }

      announceSite('cloudflare-worker', cloudflareSiteUrl(await deployWaitingForEmail(OPENNEXT_DEPLOY_COMMAND, directory, env)));
      return;
    }

    const build = buildCommand ?? defaultBuildCommand(files);
    if (build) {
      await $.spawn(wrapCommand(build, directory, 'npm', files), { interactive: true, env });
    }

    // Prefer the wrangler version the project pins (create-cloudflare adds one) over the global one.
    const localWrangler = path.join(directory, 'node_modules', '.bin', 'wrangler');
    const wranglerBinary = await fileExists(localWrangler) ? quote(localWrangler) : 'wrangler';

    // Attached to the terminal: on a new account wrangler asks to register the workers.dev subdomain, and it may ask
    // to confirm the config it generates for projects that don't have one.
    const output = await deployWaitingForEmail(buildDeployCommand({
      assets,
      compatibilityDate: assets && !hasWranglerConfig(files) ? today() : undefined,
      name,
      wranglerBinary,
    }), directory, env);
    announceSite('cloudflare-worker', cloudflareSiteUrl(output));
  }

  async destroy(plan: DestroyPlan<CloudflareWorkerConfig>): Promise<void> {
    const $ = getPty();
    const { workerName: name, accountId } = plan.currentConfig;

    // Deletes the Worker on Cloudflare only. The local project is left alone. --force skips wrangler's own
    // confirmation (the Codify plan was already confirmed).
    await $.spawn(`wrangler delete ${quote(name)} --force`, {
      cwd: os.homedir(),
      interactive: true,
      env: accountEnv(accountId),
    });
  }
}

/**
 * Next.js apps run server code, so a static upload doesn't work. The OpenNext adapter builds them into a Worker. Its
 * migrate command adds wrangler.jsonc and open-next.config.ts, installs @opennextjs/cloudflare and wrangler, and adds
 * deploy scripts to package.json.
 */
async function setUpOpenNext(directory: string, files: ProjectFiles, env?: Record<string, string>): Promise<void> {
  const $ = getPty();
  Utils.log(`${directory} is a Next.js app, so Codify sets it up for Cloudflare with the OpenNext adapter (npx @opennextjs/cloudflare migrate). It adds wrangler.jsonc and open-next.config.ts and changes package.json.`);

  const { data: pnpmVersion } = await $.spawnSafe('pnpm --version', { cwd: directory, interactive: true });
  const preinstall = openNextPreinstallCommand(files, pnpmVersion);
  if (preinstall) {
    Utils.log(`Allowing the install scripts of ${OPENNEXT_BUILD_DEPENDENCIES.join(' and ')} (used by OpenNext and wrangler) in ${directory}/pnpm-workspace.yaml.`);
    await $.spawn(preinstall, { cwd: directory, interactive: true, env });
  }

  // migrate only asks a question (whether to create one) when the app has no next.config file.
  await $.spawn(OPENNEXT_MIGRATE_COMMAND, { cwd: directory, interactive: true, stdin: !hasNextConfig(files), env });
}

/**
 * opennextjs-cloudflare deploy takes the Worker name from the wrangler config (migrate names it after package.json),
 * so the name from the Codify config is written there. Other projects get it with wrangler deploy --name instead.
 */
async function nameOpenNextWorker(name: string, directory: string): Promise<void> {
  for (const file of ['wrangler.jsonc', 'wrangler.json']) {
    const configPath = path.join(directory, file);
    if (await fileExists(configPath)) {
      const config = await fs.readFile(configPath, 'utf8');
      const renamed = setWranglerName(config, name);
      if (renamed !== config) {
        Utils.log(`Setting the Worker name in ${configPath} to ${name}.`);
        await fs.writeFile(configPath, renamed);
      }

      return;
    }
  }
}

/**
 * Next.js Cache Components hang every request of an OpenNext build on Workers (the site answers 500), so they're
 * turned off in next.config before the build. create-next-app 16.5 turns them on in every new app.
 */
async function turnOffCacheComponents(directory: string): Promise<void> {
  for (const file of NEXT_CONFIG_FILES) {
    const configPath = path.join(directory, file);
    if (await fileExists(configPath)) {
      const config = await fs.readFile(configPath, 'utf8');
      const updated = disableCacheComponents(config);
      if (updated !== config) {
        Utils.log(`Turning off cacheComponents (and partialPrefetching) in ${configPath}: OpenNext can't run them on Cloudflare Workers yet, and every page would fail with a 500.`);
        await fs.writeFile(configPath, updated);
      }

      return;
    }
  }
}

/**
 * Runs a deploy attached to the terminal (on a new account wrangler asks to register the workers.dev subdomain). When
 * Cloudflare refuses because the account's email isn't verified, the CLI shows a prompt saying it's waiting for the
 * user to click the link Cloudflare sent, and the deploy is tried again after each key press until it goes through.
 */
async function deployWaitingForEmail(command: string, directory: string, env?: Record<string, string>): Promise<string> {
  const $ = getPty();
  const options = { cwd: directory, interactive: true, stdin: true, env };
  let attempt = 0;

  for (;;) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const { data } = await $.spawn(command, options);
      return data;
    } catch (error) {
      if (!isUnverifiedEmailError(String((error as Error)?.message ?? error))) {
        throw error;
      }
    }

    // eslint-disable-next-line no-await-in-loop
    await CodifyCliSender.requestPressKeyToContinuePrompt(verifyEmailPrompt(attempt));
    attempt++;
  }
}

export function verifyEmailPrompt(attempt: number): string {
  const retry = attempt > 0
    ? chalk.redBright('Cloudflare still says your email isn\'t verified. Check that you clicked the link, then try again.\n\n')
    : '';

  return `${retry}${chalk.bold('Waiting for you to verify your email address with Cloudflare')}
Cloudflare won't deploy Workers until your email address is verified. Open the email Cloudflare sent when you signed
up and click the link in it. If you can't find it, resend it from ${chalk.underline('https://dash.cloudflare.com/profile')}.
Codify deploys again once you've verified it and pressed a key.

More information: ${chalk.underline('https://developers.cloudflare.com/fundamentals/setup/account/verify-email-address/')}`;
}

function accountEnv(accountId?: string): Record<string, string> | undefined {
  return accountId ? { CLOUDFLARE_ACCOUNT_ID: accountId } : undefined;
}

async function isDirectory(p: string): Promise<boolean> {
  try {
    return (await fs.stat(p)).isDirectory();
  } catch {
    return false;
  }
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}
