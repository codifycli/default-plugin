import { ExampleConfig } from '@codifycli/plugin-core';

import { MiseLanguage, MiseLanguageResource, versionFrom } from '../../../utils/mise-language.js';

const example: ExampleConfig = {
  title: 'Clojure on Java 21',
  description: 'Install the Clojure CLI and make sure Java 21 is there to run it.',
  configs: [
    { type: 'java', version: '21' },
    { type: 'clojure', version: 'latest' },
  ],
};

export const CLOJURE: MiseLanguage = {
  id: 'clojure',
  displayName: 'Clojure',
  miseTool: 'clojure',
  folder: 'clojure/clojure',
  command: 'clojure',
  versionCommand: "clojure --version",
  parseVersion: versionFrom(/Clojure CLI version\s+(\d+(?:\.\d+)*)/),
  exampleVersion: '1.12',
  description: 'Makes sure the Clojure CLI is installed, with a Java to run it. Uses the Clojure you already have when it fits, else installs it with mise.',
  keywords: ['jvm', 'lisp', 'clj', 'leiningen'],
  homepage: 'https://clojure.org',
  requires: ['java'],
  example1: example,
};

export class ClojureResource extends MiseLanguageResource {
  protected readonly language = CLOJURE;
}
