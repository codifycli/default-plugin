import { ExampleConfig } from '@codifycli/plugin-core';

export const exampleGithubCliBasic: ExampleConfig = {
  title: 'Install GitHub CLI with interactive login',
  description: 'Install gh and log in via browser. No token needed. Use interactiveLogin: true as a shortcut instead of a separate github-cli-auth block.',
  configs: [
    {
      type: 'github-cli',
      gitProtocol: 'ssh',
      interactiveLogin: true,
    },
  ],
};

export const exampleGithubCliFull: ExampleConfig = {
  title: 'GitHub CLI with token authentication',
  description: 'Install gh, configure SSH as the default git protocol, and authenticate with a personal access token.',
  configs: [
    {
      type: 'github-cli',
      gitProtocol: 'ssh',
    },
    {
      type: 'github-cli-auth',
      token: '<Replace me here!>',
    },
  ],
};

export const exampleGithubCliAuthBasic: ExampleConfig = {
  title: 'Authenticate GitHub CLI with a token',
  description: 'Log in to GitHub using a personal access token for non-interactive environments.',
  configs: [
    {
      type: 'github-cli-auth',
      token: '<Replace me here!>',
    },
  ],
};

export const exampleGithubCliAuthEnterprise: ExampleConfig = {
  title: 'Authenticate to GitHub Enterprise',
  description: 'Log in to a self-hosted GitHub Enterprise Server instance with a PAT.',
  configs: [
    {
      type: 'github-cli',
    },
    {
      type: 'github-cli-auth',
      token: '<Replace me here!>',
      hostname: 'github.mycompany.com',
    },
  ],
};

export const exampleGithubCliAliasBasic: ExampleConfig = {
  title: 'Add a gh CLI alias',
  description: 'Create a short alias "prc" that expands to "pr create" for faster pull request creation.',
  configs: [
    {
      type: 'github-cli-alias',
      alias: 'prc',
      expansion: 'pr create',
    },
  ],
};

export const exampleGithubCliAliasShell: ExampleConfig = {
  title: 'Full GitHub CLI setup with aliases',
  description: 'Install gh, authenticate, and set up handy aliases for common workflows.',
  configs: [
    {
      type: 'github-cli',
    },
    {
      type: 'github-cli-auth',
      token: '<Replace me here!>',
    },
    {
      type: 'github-cli-alias',
      alias: 'prc',
      expansion: 'pr create',
    },
    {
      type: 'github-cli-alias',
      alias: 'prs',
      expansion: 'pr status',
    },
  ],
};

export const exampleGithubCliSshKeyBasic: ExampleConfig = {
  title: 'Upload SSH key to GitHub',
  description: 'Register an existing local SSH public key with your GitHub account for authentication.',
  configs: [
    {
      type: 'github-cli-ssh-key',
      title: 'My Laptop',
      keyFile: '~/.ssh/id_ed25519.pub',
    },
  ],
};

export const exampleGithubCliSshKeyFull: ExampleConfig = {
  title: 'Full SSH key setup for GitHub',
  description: 'Install gh, generate an SSH key, log in through the browser with permission to manage SSH keys, then upload the key to your GitHub account.',
  configs: [
    {
      type: 'github-cli',
      gitProtocol: 'ssh',
    },
    {
      type: 'ssh-key',
      keyType: 'ed25519',
      passphrase: '',
    },
    {
      type: 'github-cli-auth',
      scopes: ['admin:public_key'],
    },
    {
      type: 'github-cli-ssh-key',
      title: 'My Laptop',
      keyFile: '~/.ssh/id_ed25519.pub',
      keyType: 'authentication',
    },
  ],
};

export const exampleGithubPagesUserSite: ExampleConfig = {
  title: 'Publish a site to <login>.github.io',
  description: 'Clone an Astro site, install its packages, then build it and publish it to your user site on GitHub Pages.',
  configs: [
    { type: 'github-cli' },
    { type: 'github-cli-auth' },
    { type: 'git-repository', repository: 'https://github.com/<Replace me here!>.git', directory: '~/projects/my-site' },
    { type: 'project-install', directory: '~/projects/my-site' },
    { type: 'github-pages', directory: '~/projects/my-site', publishDirectory: 'dist' },
  ],
};

export const exampleGithubPagesProject: ExampleConfig = {
  title: 'Publish plain HTML to a project site',
  description: 'Publish a folder of HTML files without a build step from a repository of its own, served at <login>.github.io/docs.',
  configs: [
    { type: 'github-cli' },
    { type: 'github-cli-auth' },
    { type: 'github-pages', directory: '~/projects/docs', repository: 'docs', publishDirectory: '.', buildCommand: '' },
  ],
};
