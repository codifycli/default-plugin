import { ExampleConfig } from '@codifycli/plugin-core';

import { MiseLanguage, MiseLanguageResource, versionFrom } from '../../../utils/mise-language.js';

const example: ExampleConfig = {
  title: 'Nim 2',
  description: 'Use the Nim 2 you have, else install the newest Nim 2 release with mise.',
  configs: [{ type: 'nim', version: '2' }],
};

export const NIM: MiseLanguage = {
  id: 'nim',
  displayName: 'Nim',
  miseTool: 'nim',
  folder: 'nim/nim',
  command: 'nim',
  versionCommand: "nim --version",
  parseVersion: versionFrom(/Nim Compiler Version\s+(\d+\.\d+(?:\.\d+)?)/),
  exampleVersion: '2.2',
  description: 'Makes sure the Nim compiler is installed. Uses the Nim you already have when it fits, else installs it with mise.',
  keywords: ['nimble', 'compiler', 'systems'],
  homepage: 'https://nim-lang.org',
  example1: example,
};

export class NimResource extends MiseLanguageResource {
  protected readonly language = NIM;
}
