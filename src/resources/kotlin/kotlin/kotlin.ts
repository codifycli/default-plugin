import { ExampleConfig } from '@codifycli/plugin-core';

import { MiseLanguage, MiseLanguageResource, versionFrom } from '../../../utils/mise-language.js';
import { endOfLifeReleases } from '../../../utils/runtime-releases.js';

const example: ExampleConfig = {
  title: 'Kotlin on Java 21',
  description: 'Install Kotlin and make sure Java 21 is there to run it.',
  configs: [
    { type: 'java', version: '21' },
    { type: 'kotlin', version: 'latest' },
  ],
};

export const KOTLIN: MiseLanguage = {
  id: 'kotlin',
  displayName: 'Kotlin',
  miseTool: 'kotlin',
  folder: 'kotlin/kotlin',
  command: 'kotlin',
  versionCommand: "kotlin -version",
  parseVersion: versionFrom(/Kotlin version\s+(\d+\.\d+(?:\.\d+)?)/),
  exampleVersion: '2.0',
  description: 'Makes sure the Kotlin compiler is installed, with a Java to run it. Uses the Kotlin you already have when it fits, else installs it with mise.',
  keywords: ['jvm', 'kotlinc', 'android'],
  homepage: 'https://kotlinlang.org',
  requires: ['java'],
  releases: () => endOfLifeReleases('kotlin'),
  example1: example,
};

export class KotlinResource extends MiseLanguageResource {
  protected readonly language = KOTLIN;
}
