import { CreatePlan, DestroyPlan, ModifyPlan, ParameterChange, Resource, ResourceSettings, SpawnStatus, Utils, getPty, z } from '@codifycli/plugin-core';
import { RefreshContext } from '@codifycli/plugin-core/src/resource/resource.js';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { announceSite } from '../../../utils/deploy-url.js';
import { redeploySchema, withRedeploy } from '../../../utils/redeploy.js';
import { requiresOnMacOS } from '../../../utils/requires.js';
import { defaultBuildCommand } from '../../cloudflare/wrangler-utils.js';
import { quote, readProjectFiles, wrapCommand } from '../../project-install/package-managers.js';
import { exampleGithubPagesProject, exampleGithubPagesUserSite } from '../examples.js';
import { GITHUB_REPOSITORY_REGEX, noreplyEmail, pagesUrl, parseUser, resolveRepository } from './github-pages-utils.js';

export const schema = z
  .object({
    directory: z
      .string()
      .describe('The project directory to build and publish.'),
    repository: z
      .string()
      .regex(GITHUB_REPOSITORY_REGEX)
      .optional()
      .describe('GitHub repository to publish from, as "owner/name" or just "name" for one of yours. It is created as a public repository if it doesn\'t exist. Defaults to <your-login>.github.io, which is served at https://<your-login>.github.io. Any other repository is served under a path (https://<your-login>.github.io/<name>/), so the site has to be built for that base path.'),
    publishDirectory: z
      .string()
      .optional()
      .describe('Folder the build writes the site to, relative to the directory. Defaults to "dist" (Astro, Vite).'),
    buildCommand: z
      .string()
      .optional()
      .describe('Command that builds the site, run in the directory. Defaults to the "build" script in package.json (run with the package manager the lockfile points to), if there is one. Set to "" to publish the folder as it is.'),

    redeploy: redeploySchema,
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/github-cli/github-pages/README.md' })
  .describe('Publishes a static website to GitHub Pages for free. Builds the site, pushes the output to the gh-pages branch of a GitHub repository and turns Pages on. It\'s published when Pages is off for the repository, and on every apply with redeploy.');

export type GithubPagesConfig = z.infer<typeof schema>;

const defaultConfig: Partial<GithubPagesConfig> = {
  directory: '<Replace me here!>',
  publishDirectory: 'dist',
};

const BRANCH = 'gh-pages';

export class GithubPagesResource extends Resource<GithubPagesConfig> {
  getSettings(): ResourceSettings<GithubPagesConfig> {
    return {
      id: 'github-pages',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      // Commits and pushes with git.
      requires: requiresOnMacOS('xcode-tools'),
      dependencies: ['github-cli', 'github-cli-auth', 'git', 'git-repository', 'git-repositories', 'web-app', 'project-install', 'project-installs'],
      parameterSettings: {
        // Only Pages being on for the repository is tracked. The rest describes how to publish it the first time.
        directory: { type: 'directory', setting: true },
        publishDirectory: { type: 'string', setting: true },
        buildCommand: { type: 'string', setting: true },
        redeploy: { type: 'boolean', canModify: true },
      },
      allowMultiple: {
        identifyingParameters: ['repository'],
      },
      registry: {
        category: ResourceCategory.CLOUD_INFRASTRUCTURE,
        keywords: ['github', 'pages', 'hosting', 'deploy', 'static-site', 'website'],
        homepage: 'https://pages.github.com',
        alternatives: ['cloudflare-worker', 'vercel-project', 'netlify-site'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleGithubPagesUserSite,
          example2: exampleGithubPagesProject,
        },
      },
    };
  }

  async refresh(
    parameters: Partial<GithubPagesConfig>,
    context: RefreshContext<GithubPagesConfig>,
  ): Promise<Partial<GithubPagesConfig> | null> {
    const $ = getPty();
    const user = parseUser((await $.spawnSafe('gh api user --jq \'.id,.login\'')).data);
    // Not signed in (or gh not installed) yet during the first plan: publish, and let that report any real problem.
    if (!user) {
      return null;
    }

    const repository = resolveRepository(user.login, parameters.repository);
    const { status } = await $.spawnSafe(`gh api ${quote(`repos/${repository}/pages`)}`);
    if (status !== SpawnStatus.SUCCESS) {
      return null;
    }

    return withRedeploy(parameters.repository ? { repository: parameters.repository } : {}, parameters.redeploy, context.commandType);
  }

  async create(plan: CreatePlan<GithubPagesConfig>): Promise<void> {
    await publish(plan.desiredConfig);
  }

  // Only redeploy can change: Pages is on, so this builds the site and publishes it again.
  async modify(pc: ParameterChange<GithubPagesConfig>, plan: ModifyPlan<GithubPagesConfig>): Promise<void> {
    if (pc.name === 'redeploy' && pc.newValue) {
      await publish(plan.desiredConfig);
    }
  }

  async destroy(plan: DestroyPlan<GithubPagesConfig>): Promise<void> {
    const $ = getPty();
    const user = parseUser((await $.spawn('gh api user --jq \'.id,.login\'', { interactive: true })).data);
    if (!user) {
      throw new Error('github-pages: unable to read your GitHub login. Sign in with gh auth login first.');
    }

    // Turns Pages off. The repository and its gh-pages branch stay.
    const repository = resolveRepository(user.login, plan.currentConfig.repository);
    await $.spawn(`gh api -X DELETE ${quote(`repos/${repository}/pages`)}`, { interactive: true });
  }
}

/** Builds the site, pushes the output to the gh-pages branch and points Pages at it. */
async function publish(config: GithubPagesConfig): Promise<void> {
  const { directory, buildCommand, publishDirectory = 'dist' } = config;
  const $ = getPty();

  const files = await readProjectFiles(directory);
  if (!files) {
    throw new Error(`github-pages: ${directory} doesn't exist. Clone the project first, for example with a git-repository resource.`);
  }

  const user = parseUser((await $.spawn('gh api user --jq \'.id,.login\'', { interactive: true })).data);
  if (!user) {
    throw new Error('github-pages: unable to read your GitHub login. Sign in with the github-cli-auth resource first.');
  }

  const repository = resolveRepository(user.login, config.repository);
  const { status: repoStatus } = await $.spawnSafe(`gh repo view ${quote(repository)} --json name`, { interactive: true });
  if (repoStatus !== SpawnStatus.SUCCESS) {
    Utils.log(`Creating the public GitHub repository ${repository} for the site.`);
    await $.spawn(`gh repo create ${quote(repository)} --public`, { interactive: true });
  }

  const build = buildCommand ?? defaultBuildCommand(files);
  if (build) {
    await $.spawn(wrapCommand(build, directory, 'npm', files), { interactive: true });
  }

  const output = path.resolve(directory, publishDirectory);
  if (!await isDirectory(output)) {
    throw new Error(`github-pages: the build didn't produce ${output}. Set publishDirectory to the folder the build writes the site to.`);
  }

  // Publish from a fresh repository holding only the build output, so the project's own git history is untouched.
  const staging = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-gh-pages-'));
  try {
    await fs.cp(output, staging, { recursive: true });
    // Without it, GitHub runs Jekyll and drops folders that start with an underscore (like Astro's _astro).
    await fs.writeFile(path.join(staging, '.nojekyll'), '');

    const identity = `-c user.name=${quote(user.login)} -c user.email=${quote(noreplyEmail(user.id, user.login))}`;
    // gh supplies the credentials, so the push works however git itself is set up.
    const credentials = '-c credential.helper= -c credential.helper=\'!gh auth git-credential\'';
    await $.spawn(`git init -b ${BRANCH}`, { cwd: staging });
    await $.spawn('git add -A', { cwd: staging });
    await $.spawn(`git ${identity} commit -m 'Publish site with Codify'`, { cwd: staging });
    // Replaces what the gh-pages branch held: it only ever holds the published build.
    await $.spawn(`git ${credentials} push --force ${quote(`https://github.com/${repository}.git`)} ${BRANCH}`, {
      cwd: staging,
      interactive: true,
    });
  } finally {
    await fs.rm(staging, { recursive: true, force: true });
  }

  const pagesEndpoint = quote(`repos/${repository}/pages`);
  const source = `-f source[branch]=${BRANCH} -f source[path]=/`;
  const { status } = await $.spawnSafe(`gh api -X POST ${pagesEndpoint} ${source}`, { interactive: true });
  if (status !== SpawnStatus.SUCCESS) {
    // GitHub turns Pages on by itself for some pushes. Point it at the branch either way.
    await $.spawn(`gh api -X PUT ${pagesEndpoint} ${source}`, { interactive: true });
  }

  announceSite('github-pages', pagesUrl(repository), 'once GitHub finishes building it, usually within a minute');
}

async function isDirectory(p: string): Promise<boolean> {
  try {
    return (await fs.stat(p)).isDirectory();
  } catch {
    return false;
  }
}
