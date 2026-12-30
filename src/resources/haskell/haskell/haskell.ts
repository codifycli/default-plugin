import { ExampleConfig } from '@codifycli/plugin-core';

import { MiseLanguage, MiseLanguageResource, versionFrom } from '../../../utils/mise-language.js';
import { endOfLifeReleases } from '../../../utils/runtime-releases.js';

const example: ExampleConfig = {
  title: 'GHC 9.10',
  description: 'Use the GHC 9.10 you have, else install the newest 9.10 release with mise.',
  configs: [{ type: 'haskell', version: '9.10' }],
};

export const HASKELL: MiseLanguage = {
  id: 'haskell',
  displayName: 'Haskell (GHC)',
  miseTool: 'ghc',
  folder: 'haskell/haskell',
  command: 'ghc',
  versionCommand: "ghc --numeric-version",
  parseVersion: versionFrom(/^(\d+\.\d+(?:\.\d+)?)/m),
  exampleVersion: '9.10',
  description: 'Makes sure GHC, the Haskell compiler, is installed. Uses the GHC you already have when it fits, else installs it with mise.',
  keywords: ['ghc', 'cabal', 'stack', 'functional'],
  homepage: 'https://www.haskell.org',
  releases: () => endOfLifeReleases('ghc'),
  example1: example,
};

export class HaskellResource extends MiseLanguageResource {
  protected readonly language = HASKELL;
}
