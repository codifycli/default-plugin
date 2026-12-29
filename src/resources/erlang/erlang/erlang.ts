import { ExampleConfig } from '@codifycli/plugin-core';

import { MiseLanguage, MiseLanguageResource, versionFrom } from '../../../utils/mise-language.js';
import { endOfLifeReleases } from '../../../utils/runtime-releases.js';

const example: ExampleConfig = {
  title: 'Erlang/OTP 27',
  description: 'Use the Erlang/OTP 27 you have, else build the newest 27 release with mise.',
  configs: [{ type: 'erlang', version: '27' }],
};

export const ERLANG: MiseLanguage = {
  id: 'erlang',
  displayName: 'Erlang',
  miseTool: 'erlang',
  folder: 'erlang/erlang',
  command: 'erl',
  versionCommand: "erl -noshell -eval '{ok, V} = file:read_file(filename:join([code:root_dir(), \"releases\", erlang:system_info(otp_release), \"OTP_VERSION\"])), io:fwrite(V), halt().'",
  parseVersion: versionFrom(/^(\d+(?:\.\d+)*)/m),
  exampleVersion: '27',
  description: 'Makes sure Erlang/OTP is installed. Uses the Erlang you already have when it fits, else installs it with mise.',
  keywords: ['otp', 'beam', 'erl'],
  homepage: 'https://www.erlang.org',
  releases: () => endOfLifeReleases('erlang'),
  example1: example,
};

export class ErlangResource extends MiseLanguageResource {
  protected readonly language = ERLANG;
}
