import { ExampleConfig } from '@codifycli/plugin-core';

import { MiseLanguage, MiseLanguageResource, versionFrom } from '../../../utils/mise-language.js';
import { endOfLifeReleases } from '../../../utils/runtime-releases.js';

const example: ExampleConfig = {
  title: 'Elixir with a matching Erlang',
  description: 'Pin both, so Elixir runs on an Erlang/OTP release it was compiled for.',
  configs: [
    { type: 'erlang', version: '27' },
    { type: 'elixir', version: '1.17' },
  ],
};

export const ELIXIR: MiseLanguage = {
  id: 'elixir',
  displayName: 'Elixir',
  miseTool: 'elixir',
  folder: 'elixir/elixir',
  command: 'elixir',
  versionCommand: "elixir --version",
  parseVersion: versionFrom(/Elixir\s+(\d+\.\d+(?:\.\d+)?)/),
  exampleVersion: '1.17',
  description: 'Makes sure Elixir is installed, with the Erlang it runs on. Uses the Elixir you already have when it fits, else installs it with mise.',
  keywords: ['phoenix', 'mix', 'beam', 'otp'],
  homepage: 'https://elixir-lang.org',
  requires: ['erlang'],
  releases: () => endOfLifeReleases('elixir'),
  example1: example,
};

export class ElixirResource extends MiseLanguageResource {
  protected readonly language = ELIXIR;
}
