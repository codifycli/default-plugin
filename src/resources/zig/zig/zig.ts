import { ExampleConfig } from '@codifycli/plugin-core';

import { MiseLanguage, MiseLanguageResource, versionFrom } from '../../../utils/mise-language.js';

const example: ExampleConfig = {
  title: 'Zig 0.13',
  description: 'Pin the Zig release a project builds with, since Zig changes between releases before 1.0.',
  configs: [{ type: 'zig', version: '0.13' }],
};

export const ZIG: MiseLanguage = {
  id: 'zig',
  displayName: 'Zig',
  miseTool: 'zig',
  folder: 'zig/zig',
  command: 'zig',
  versionCommand: "zig version",
  parseVersion: versionFrom(/^(\d+\.\d+(?:\.\d+)?)/m),
  exampleVersion: '0.13',
  description: 'Makes sure the Zig compiler is installed. Uses the Zig you already have when it fits, else installs it with mise.',
  keywords: ['ziglang', 'systems', 'compiler'],
  homepage: 'https://ziglang.org',
  example1: example,
};

export class ZigResource extends MiseLanguageResource {
  protected readonly language = ZIG;
}
