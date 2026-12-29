import { ExampleConfig } from '@codifycli/plugin-core';

import { MiseLanguage, MiseLanguageResource, versionFrom } from '../../../utils/mise-language.js';
import { endOfLifeReleases } from '../../../utils/runtime-releases.js';

const example: ExampleConfig = {
  title: 'Gleam',
  description: 'Install the newest Gleam, and Erlang when you have none.',
  configs: [{ type: 'gleam', version: 'latest' }],
};

export const GLEAM: MiseLanguage = {
  id: 'gleam',
  displayName: 'Gleam',
  miseTool: 'gleam',
  folder: 'gleam/gleam',
  command: 'gleam',
  versionCommand: "gleam --version",
  parseVersion: versionFrom(/gleam\s+(\d+\.\d+(?:\.\d+)?)/),
  exampleVersion: '1.5',
  description: 'Makes sure Gleam is installed, with the Erlang it runs on. Uses the Gleam you already have when it fits, else installs it with mise.',
  keywords: ['beam', 'erlang', 'functional'],
  homepage: 'https://gleam.run',
  requires: ['erlang'],
  releases: () => endOfLifeReleases('gleam'),
  example1: example,
};

export class GleamResource extends MiseLanguageResource {
  protected readonly language = GLEAM;
}
