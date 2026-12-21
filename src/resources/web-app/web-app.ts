import { CreatePlan, DestroyPlan, ExampleConfig, Resource, ResourceSettings, getPty, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import path from 'node:path';

import { FRAMEWORKS, folderNameProblem, scaffoldCommand } from './web-app-utils.js';

export const schema = z
  .object({
    framework: z
      .enum(FRAMEWORKS)
      .describe('The kind of app to create. "next" is a Next.js app (create-next-app with TypeScript, Tailwind CSS, ESLint and the App Router). "react" is a React app built with Vite (the react-ts template), which builds to static files in dist.'),
    directory: z
      .string()
      .describe('Folder to create the app in (e.g. ~/projects/my-website). Nothing happens when it already exists. For Next.js the folder name becomes the package name, so use lowercase letters, numbers and dashes.'),
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/web-app/README.md' })
  .describe('Creates a new, empty Next.js or React (Vite) app in a folder, ready for npm install and npm run dev. Runs once, when the folder doesn\'t exist yet, and never deletes it.');

export type WebAppConfig = z.infer<typeof schema>;

const defaultConfig: Partial<WebAppConfig> = {
  framework: 'next',
  directory: '<Replace me here!>',
};

const exampleNext: ExampleConfig = {
  title: 'New Next.js app',
  description: 'Install Node.js, create an empty Next.js app and install its packages, so npm run dev works right away.',
  configs: [
    { type: 'nvm', nodeVersions: ['lts'], global: 'lts' },
    { type: 'web-app', framework: 'next', directory: '~/projects/my-website' },
    { type: 'project-install', directory: '~/projects/my-website', dependsOn: ['web-app'] },
  ],
};

const exampleReactOnCloudflare: ExampleConfig = {
  title: 'New React app on Cloudflare',
  description: 'Create an empty React app with Vite, install its packages and put it online on a free workers.dev address.',
  configs: [
    { type: 'nvm', nodeVersions: ['lts'], global: 'lts' },
    { type: 'web-app', framework: 'react', directory: '~/projects/my-react-app' },
    { type: 'project-install', directory: '~/projects/my-react-app', dependsOn: ['web-app'] },
    { type: 'wrangler' },
    { type: 'wrangler-auth' },
    { type: 'cloudflare-worker', workerName: 'my-react-app', directory: '~/projects/my-react-app', assets: './dist' },
  ],
};

export class WebAppResource extends Resource<WebAppConfig> {
  getSettings(): ResourceSettings<WebAppConfig> {
    return {
      id: 'web-app',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        directory: { type: 'directory' },
        // Only whether the folder exists is tracked: an app that was changed since is still the user's app.
        framework: { type: 'string', setting: true },
      },
      allowMultiple: {
        identifyingParameters: ['directory'],
      },
      dependencies: ['nvm', 'fnm', 'node', 'asdf-install', 'mise-tool', 'mise-install', 'npm'],
      import: {
        disabled: true,
      },
      destroy: {
        mode: 'never',
      },
      registry: {
        category: ResourceCategory.PROJECTS_SCRIPTS,
        keywords: ['nextjs', 'react', 'vite', 'scaffold', 'create-next-app', 'create-vite', 'website', 'starter'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleNext,
          example2: exampleReactOnCloudflare,
        },
      },
    };
  }

  override async refresh(parameters: Partial<WebAppConfig>): Promise<Partial<WebAppConfig> | null> {
    return parameters.directory && await exists(parameters.directory) ? parameters : null;
  }

  override async create(plan: CreatePlan<WebAppConfig>): Promise<void> {
    const { framework, directory } = plan.desiredConfig;
    const name = path.basename(directory);
    const problem = folderNameProblem(framework, name);
    if (problem) {
      throw new Error(`web-app: ${problem}.`);
    }

    const parent = path.dirname(directory);
    await fs.mkdir(parent, { recursive: true });
    // npx comes from the Node.js the shell startup file sets up (nvm, fnm, ...), so the shell is interactive.
    await getPty().spawn(scaffoldCommand(framework, name), { cwd: parent, interactive: true });
  }

  // Never deletes the app: it holds the user's work.
  override async destroy(_plan: DestroyPlan<WebAppConfig>): Promise<void> {}
}

async function exists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}
