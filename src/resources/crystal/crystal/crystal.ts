import { ExampleConfig } from '@codifycli/plugin-core';

import { MiseLanguage, MiseLanguageResource, versionFrom } from '../../../utils/mise-language.js';

const example: ExampleConfig = {
  title: 'Crystal',
  description: 'Install the newest Crystal release with mise when you have none.',
  configs: [{ type: 'crystal', version: 'latest' }],
};

export const CRYSTAL: MiseLanguage = {
  id: 'crystal',
  displayName: 'Crystal',
  miseTool: 'crystal',
  folder: 'crystal/crystal',
  command: 'crystal',
  versionCommand: "crystal --version",
  parseVersion: versionFrom(/Crystal\s+(\d+\.\d+(?:\.\d+)?)/),
  exampleVersion: '1.14',
  description: 'Makes sure the Crystal compiler is installed. Uses the Crystal you already have when it fits, else installs it with mise.',
  keywords: ['compiler', 'ruby-like', 'shards'],
  homepage: 'https://crystal-lang.org',
  example1: example,
};

export class CrystalResource extends MiseLanguageResource {
  protected readonly language = CRYSTAL;
}
