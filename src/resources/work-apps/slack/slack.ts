import { ExampleConfig, ResourceSettings, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { WorkAppConfig, WorkAppDefinition, WorkAppResource } from '../work-app-resource.js';
import { slackDownloadUrl } from '../work-app-utils.js';

const schema = z
  .object({})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/work-apps/slack/README.md' })
  .describe('Installs the Slack desktop app for team chat on macOS (Homebrew cask) and Linux (Slack\'s own .deb on Debian and Ubuntu, its .rpm on Fedora and RHEL).');

/** Asks Slack's release service for the newest Linux package */
async function downloadUrl(format: string): Promise<string> {
  const variant = format === 'rpm' ? 'rpm' : 'deb';
  let answer: unknown = {};
  try {
    const response = await fetch(`https://slack.com/api/desktop.latestRelease?arch=x64&variant=${variant}`);
    if (response.ok) {
      answer = await response.json();
    }
  } catch {
    // slackDownloadUrl says what went wrong
  }

  return slackDownloadUrl(answer, variant);
}

const SLACK: WorkAppDefinition = {
  name: 'Slack',
  macOS: { app: 'Slack.app', cask: 'slack' },
  linux: {
    commands: ['slack'],
    packages: { deb: 'slack-desktop', rpm: 'slack' },
    downloadUrl,
    unsupportedMessage: 'Slack only makes Linux packages for Debian based (Ubuntu, Debian, Mint) and Red Hat based (Fedora, RHEL) systems. On Arch, install the AUR\'s slack-desktop package with the aur resource, or com.slack.Slack with the flatpak resource.',
    aptSources: ['/etc/apt/sources.list.d/slack.list'],
  },
};

const exampleSlack: ExampleConfig = {
  title: 'Slack',
  description: 'Install the Slack desktop app on a Mac or a Debian, Ubuntu or Fedora machine, then sign in to your workspaces from the app.',
  configs: [{ type: 'slack' }],
};

const exampleRemoteWork: ExampleConfig = {
  title: 'Chat and video calls for remote work',
  description: 'Install Slack for team chat and Zoom for meetings, the two apps most teams ask new people to set up first.',
  configs: [
    { type: 'slack' },
    { type: 'zoom' },
  ],
};

export class SlackResource extends WorkAppResource {
  protected readonly app = SLACK;

  getSettings(): ResourceSettings<WorkAppConfig> {
    return {
      id: 'slack',
      operatingSystems: [OS.Darwin, OS.Linux],
      requires: { macOS: ['homebrew'] },
      schema,
      registry: {
        category: ResourceCategory.UTILITIES,
        keywords: ['chat', 'messaging', 'team', 'workspace', 'communication', 'remote-work', 'huddles'],
        homepage: 'https://slack.com',
        defaultConfig: {},
        exampleConfigs: {
          example1: exampleSlack,
          example2: exampleRemoteWork,
        },
      },
    };
  }
}
