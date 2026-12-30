import { ExampleConfig, Resource, ResourceSettings, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { NerdFontsParameter } from './fonts-parameter.js';
import { FONT_NAME_REGEX } from './nerd-fonts-utils.js';

export const schema = z.object({
  fonts: z.array(
    z.string().regex(FONT_NAME_REGEX).describe('A font\'s name as Nerd Fonts publishes it, e.g. "JetBrainsMono", "FiraCode", "Meslo", "CascadiaCode", "Hack".'),
  )
    .describe('Nerd Fonts to install, e.g. ["JetBrainsMono", "Meslo"]. Each is the newest release from github.com/ryanoasis/nerd-fonts, with all of its weights.')
    .optional(),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/nerd-fonts/README.md' })
  .describe('Installs Nerd Fonts: programming fonts like JetBrains Mono, Fira Code and Meslo with icons added, which terminal prompts (Starship, powerlevel10k), file managers and editors use to show git, folder and language symbols.');

export type NerdFontsConfig = z.infer<typeof schema>;

const defaultConfig: Partial<NerdFontsConfig> = {
  fonts: [],
}

const exampleFonts: ExampleConfig = {
  title: 'Coding fonts with icons',
  description: 'Install JetBrains Mono and Fira Code with the Nerd Font icons, ready to pick in your terminal and editor.',
  configs: [{
    type: 'nerd-fonts',
    fonts: ['JetBrainsMono', 'FiraCode'],
  }],
}

const exampleWithPrompt: ExampleConfig = {
  title: 'Nerd Font for a powerline prompt',
  description: 'Install the Meslo Nerd Font and Starship with the Pastel Powerline preset, whose arrows and icons need it.',
  configs: [
    { type: 'nerd-fonts', fonts: ['Meslo'] },
    { type: 'starship', preset: 'pastel-powerline' },
  ],
}

export class NerdFontsResource extends Resource<NerdFontsConfig> {
  getSettings(): ResourceSettings<NerdFontsConfig> {
    return {
      id: 'nerd-fonts',
      requires: { linux: ['unzip'] },
      operatingSystems: [OS.Darwin, OS.Linux, OS.Windows],
      schema,
      parameterSettings: {
        fonts: { stateful: new NerdFontsParameter(), primary: true, destroyItems: true },
      },
      // There is nothing to install besides the fonts: destroying it removes fonts
      destroy: { mode: 'itemsOnly' },
      registry: {
        category: ResourceCategory.SYSTEM_DESKTOP,
        keywords: ['font', 'fonts', 'icons', 'glyphs', 'powerline', 'terminal', 'jetbrains-mono', 'fira-code', 'meslo'],
        homepage: 'https://www.nerdfonts.com',
        defaultConfig,
        exampleConfigs: {
          example1: exampleFonts,
          example2: exampleWithPrompt,
        },
      },
    }
  }

  // Fonts are files: there is no program to look for, so the resource is always there
  override async refresh(): Promise<Partial<NerdFontsConfig> | null> {
    return {};
  }

  override async create(): Promise<void> {}

  override async destroy(): Promise<void> {}
}
