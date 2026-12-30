import { ExampleConfig, ResourceSettings, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { WorkAppConfig, WorkAppDefinition, WorkAppResource } from '../work-app-resource.js';
import { LinuxPackageFormat, zoomDownloadUrl } from '../work-app-utils.js';

const schema = z
  .object({})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/work-apps/zoom/README.md' })
  .describe('Installs the Zoom desktop app (Zoom Workplace) for video meetings on macOS (Homebrew cask) and Linux (Zoom\'s own .deb, .rpm or Arch package).');

const ZOOM: WorkAppDefinition = {
  name: 'Zoom',
  macOS: { app: 'zoom.us.app', cask: 'zoom' },
  linux: {
    commands: ['zoom'],
    packages: { deb: 'zoom', pacman: 'zoom', rpm: 'zoom' },
    downloadUrl: async (format: LinuxPackageFormat) => zoomDownloadUrl(format),
    unsupportedMessage: 'Zoom only makes Linux packages for Debian based (Ubuntu, Debian, Mint), Red Hat based (Fedora, RHEL) and Arch based systems.',
    aptSources: [],
  },
};

const exampleZoom: ExampleConfig = {
  title: 'Zoom',
  description: 'Install the Zoom desktop app on a Mac or a Linux machine, so meeting links open in the app instead of the browser.',
  configs: [{ type: 'zoom' }],
};

const exampleMeetings: ExampleConfig = {
  title: 'Zoom with a browser for meeting links',
  description: 'Install Zoom and Google Chrome, for the calls that start from a calendar invite in the browser.',
  configs: [
    { type: 'zoom' },
    { type: 'google-chrome' },
  ],
};

export class ZoomResource extends WorkAppResource {
  protected readonly app = ZOOM;

  getSettings(): ResourceSettings<WorkAppConfig> {
    return {
      id: 'zoom',
      operatingSystems: [OS.Darwin, OS.Linux],
      requires: { macOS: ['homebrew'] },
      schema,
      registry: {
        category: ResourceCategory.UTILITIES,
        keywords: ['video', 'meetings', 'calls', 'conferencing', 'webinar', 'remote-work', 'zoom-workplace'],
        homepage: 'https://zoom.us',
        defaultConfig: {},
        exampleConfigs: {
          example1: exampleZoom,
          example2: exampleMeetings,
        },
      },
    };
  }
}
