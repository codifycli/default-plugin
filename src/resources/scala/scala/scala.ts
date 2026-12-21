import { ExampleConfig } from '@codifycli/plugin-core';

import { MiseLanguage, MiseLanguageResource, versionFrom } from '../../../utils/mise-language.js';
import { endOfLifeReleases } from '../../../utils/runtime-releases.js';

const example: ExampleConfig = {
  title: 'Scala 3',
  description: 'Install the newest Scala 3 release, and a Java when you have none.',
  configs: [{ type: 'scala', version: '3' }],
};

export const SCALA: MiseLanguage = {
  id: 'scala',
  displayName: 'Scala',
  miseTool: 'scala',
  folder: 'scala/scala',
  command: 'scala',
  versionCommand: "scala -version",
  parseVersion: versionFrom(/Scala (?:version[^:\n]*:|code runner version)\s*(\d+\.\d+(?:\.\d+)?)/),
  exampleVersion: '3.5',
  description: 'Makes sure Scala is installed, with a Java to run it. Uses the Scala you already have when it fits, else installs it with mise.',
  keywords: ['jvm', 'sbt', 'functional'],
  homepage: 'https://www.scala-lang.org',
  requires: ['java'],
  releases: () => endOfLifeReleases('scala'),
  example1: example,
};

export class ScalaResource extends MiseLanguageResource {
  protected readonly language = SCALA;
}
