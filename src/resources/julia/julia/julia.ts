import { ExampleConfig } from '@codifycli/plugin-core';

import { MiseLanguage, MiseLanguageResource, versionFrom } from '../../../utils/mise-language.js';
import { endOfLifeReleases } from '../../../utils/runtime-releases.js';

const example: ExampleConfig = {
  title: 'Julia',
  description: 'Install the newest Julia release, and keep it current.',
  configs: [{ type: 'julia', version: 'latest' }],
};

export const JULIA: MiseLanguage = {
  id: 'julia',
  displayName: 'Julia',
  miseTool: 'julia',
  folder: 'julia/julia',
  command: 'julia',
  versionCommand: "julia --version",
  parseVersion: versionFrom(/julia version\s+(\d+\.\d+(?:\.\d+)?)/),
  exampleVersion: '1.11',
  description: 'Makes sure Julia is installed. Uses the Julia you already have when it fits, else installs it with mise.',
  keywords: ['scientific', 'data-science', 'numerical'],
  homepage: 'https://julialang.org',
  releases: () => endOfLifeReleases('julia'),
  example1: example,
};

export class JuliaResource extends MiseLanguageResource {
  protected readonly language = JULIA;
}
