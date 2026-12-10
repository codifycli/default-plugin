import { ExampleConfig } from '@codifycli/plugin-core';

export const exampleDeployToNetlify: ExampleConfig = {
  title: 'Deploy a site from GitHub to Netlify',
  description: 'Install Node.js and the Netlify CLI, log in in the browser, clone a site and deploy it to a free netlify.app URL.',
  configs: [
    { type: 'nvm', nodeVersions: ['lts'], global: 'lts' },
    { type: 'netlify' },
    { type: 'netlify-auth' },
    { type: 'git-repository', repository: 'https://github.com/<Replace me here!>.git', directory: '~/projects/my-site' },
    { type: 'project-install', directory: '~/projects/my-site' },
    { type: 'netlify-site', siteName: 'my-astro-site', directory: '~/projects/my-site', publishDirectory: 'dist' },
  ],
};

export const exampleNetlifyTeam: ExampleConfig = {
  title: 'Deploy to a Netlify team',
  description: 'Deploy a project you already cloned to a team on Netlify, publishing its build folder.',
  configs: [
    { type: 'netlify' },
    { type: 'netlify-auth' },
    { type: 'netlify-site', siteName: 'acme-marketing-site', directory: '~/projects/marketing-site', team: '<Replace me here!>', publishDirectory: 'dist' },
  ],
};

export const exampleNetlifyCli: ExampleConfig = {
  title: 'Install the Netlify CLI with Node.js',
  description: 'Install the Node.js LTS with nvm, then the Netlify CLI, to deploy and manage sites from the terminal.',
  configs: [
    { type: 'nvm', nodeVersions: ['lts'], global: 'lts' },
    { type: 'netlify' },
  ],
};
