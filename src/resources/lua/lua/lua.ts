import { ExampleConfig } from '@codifycli/plugin-core';

import { MiseLanguage, MiseLanguageResource, versionFrom } from '../../../utils/mise-language.js';
import { endOfLifeReleases } from '../../../utils/runtime-releases.js';

const example: ExampleConfig = {
  title: 'Lua 5.4',
  description: 'Use the Lua 5.4 you have, else install the newest 5.4 release with mise.',
  configs: [{ type: 'lua', version: '5.4' }],
};

export const LUA: MiseLanguage = {
  id: 'lua',
  displayName: 'Lua',
  miseTool: 'lua',
  folder: 'lua/lua',
  command: 'lua',
  versionCommand: "lua -v",
  parseVersion: versionFrom(/Lua\s+(\d+\.\d+(?:\.\d+)?)/),
  exampleVersion: '5.4',
  description: 'Makes sure Lua is installed. Uses the Lua you already have when it fits, else installs it with mise.',
  keywords: ['luarocks', 'scripting', 'neovim', 'love2d'],
  homepage: 'https://www.lua.org',
  releases: () => endOfLifeReleases('lua'),
  example1: example,
};

export class LuaResource extends MiseLanguageResource {
  protected readonly language = LUA;
}
