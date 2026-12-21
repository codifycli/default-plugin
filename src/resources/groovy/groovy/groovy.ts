import { ExampleConfig } from '@codifycli/plugin-core';

import { MiseLanguage, MiseLanguageResource, versionFrom } from '../../../utils/mise-language.js';

const example: ExampleConfig = {
  title: 'Groovy 4',
  description: 'Use the Groovy 4 you have, else install the newest 4.x release with mise.',
  configs: [{ type: 'groovy', version: '4' }],
};

export const GROOVY: MiseLanguage = {
  id: 'groovy',
  displayName: 'Groovy',
  miseTool: 'groovy',
  folder: 'groovy/groovy',
  command: 'groovy',
  versionCommand: "groovy --version",
  parseVersion: versionFrom(/Groovy Version:\s*(\d+\.\d+(?:\.\d+)?)/),
  exampleVersion: '4.0',
  description: 'Makes sure Groovy is installed, with a Java to run it. Uses the Groovy you already have when it fits, else installs it with mise.',
  keywords: ['jvm', 'gradle', 'scripting'],
  homepage: 'https://groovy-lang.org',
  requires: ['java'],
  example1: example,
};

export class GroovyResource extends MiseLanguageResource {
  protected readonly language = GROOVY;
}
