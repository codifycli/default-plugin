import { ExampleConfig } from '@codifycli/plugin-core';

import { MiseLanguage, MiseLanguageResource, versionFrom } from '../../../utils/mise-language.js';
import { endOfLifeReleases } from '../../../utils/runtime-releases.js';

const example: ExampleConfig = {
  title: 'Perl 5.40 or the system Perl',
  description: 'Use the Perl 5.40 you have, else build the newest 5.40 release with mise.',
  configs: [{ type: 'perl', version: '5.40' }],
};

export const PERL: MiseLanguage = {
  id: 'perl',
  displayName: 'Perl',
  miseTool: 'perl',
  folder: 'perl/perl',
  command: 'perl',
  versionCommand: "perl -e 'print $^V'",
  parseVersion: versionFrom(/v(\d+\.\d+(?:\.\d+)?)/),
  exampleVersion: '5.40',
  description: 'Makes sure Perl is installed. Uses the Perl you already have (macOS and most Linux systems ship one) when it fits, else installs it with mise.',
  keywords: ['cpan', 'scripting'],
  homepage: 'https://www.perl.org',
  realInUsrBin: true,
  releases: () => endOfLifeReleases('perl'),
  example1: example,
};

export class PerlResource extends MiseLanguageResource {
  protected readonly language = PERL;
}
