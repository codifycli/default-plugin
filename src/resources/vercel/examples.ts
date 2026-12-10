import { ExampleConfig } from '@codifycli/plugin-core';

export const exampleDeployToVercel: ExampleConfig = {
  title: 'Deploy a site from GitHub to Vercel',
  description: 'Install Node.js and the Vercel CLI, log in in the browser, clone a site and deploy it to a free vercel.app URL.',
  configs: [
    { type: 'nvm', nodeVersions: ['lts'], global: 'lts' },
    { type: 'vercel' },
    { type: 'vercel-auth' },
    { type: 'git-repository', repository: 'https://github.com/<Replace me here!>.git', directory: '~/projects/my-site' },
    { type: 'vercel-project', projectName: 'my-site', directory: '~/projects/my-site' },
  ],
};

export const exampleVercelTeam: ExampleConfig = {
  title: 'Deploy to a Vercel team',
  description: 'Deploy a project you already cloned to your team\'s Vercel account instead of your personal one.',
  configs: [
    { type: 'vercel' },
    { type: 'vercel-auth' },
    { type: 'vercel-project', projectName: 'marketing-site', directory: '~/projects/marketing-site', team: '<Replace me here!>' },
  ],
};

export const exampleVercelCli: ExampleConfig = {
  title: 'Install the Vercel CLI with Node.js',
  description: 'Install the Node.js LTS with nvm, then the Vercel CLI, to deploy and manage projects from the terminal.',
  configs: [
    { type: 'nvm', nodeVersions: ['lts'], global: 'lts' },
    { type: 'vercel' },
  ],
};
