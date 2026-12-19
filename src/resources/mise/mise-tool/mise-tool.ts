import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  getPty,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  SpawnStatus,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { miseUnuse, miseUse, readGlobalSpecs, readGlobalToolOptions } from '../mise-cli.js';
import { buildToolSpec, OPTION_KEY_REGEX, OPTION_VALUE_REGEX, parseToolSpec, TOOL_NAME_REGEX, TOOL_VERSION_REGEX } from '../mise-utils.js';
import { MiseToolVersionsParameter } from './versions-parameter.js';

const schema = z.object({
  tool: z
    .string()
    .regex(TOOL_NAME_REGEX, 'Use a tool name from the mise registry (node) or a backend identifier (npm:prettier, github:owner/repo), without a version')
    .describe('The tool, by its name in the mise registry (e.g. node, python, terraform) or a backend identifier for tools outside it (e.g. npm:prettier, cargo:ripgrep, github:BurntSushi/ripgrep).'),
  versions: z
    .array(
      z.string()
        .regex(TOOL_VERSION_REGEX, 'Versions can only hold letters, digits and . _ : / + -')
        .describe('A version or version prefix (e.g. "22", "3.12.4"), or "latest" / "lts".')
    )
    .min(1)
    .describe('Versions to install and make your global default (e.g. ["lts"], ["3.13", "3.12"]). The first one is the default. A prefix like "22" means the newest 22.x release. "latest" and "lts" are kept current: each apply installs the newest release when it isn\'t yet.'),
  options: z
    .record(
      z.string().regex(OPTION_KEY_REGEX, 'Option names can only hold letters, digits and . _ -').describe('Option name.'),
      z.string().regex(OPTION_VALUE_REGEX, 'Option values can\'t hold spaces or , = [ ]').describe('Option value.')
    )
    .describe('Tool options, written to the config next to the version (e.g. { "bin": "rg" } to name the binary of a github: tool). Each backend and tool has its own: https://mise.jdx.dev/dev-tools/backends/')
    .optional(),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/mise/mise-tool/README.md' })
  .describe('Installs one tool with mise (e.g. Node.js, Python, Terraform or an npm or cargo package), sets the versions you use by default and the tool\'s options.');

export type MiseToolConfig = z.infer<typeof schema>;

const defaultConfig: Partial<MiseToolConfig> = {
  tool: '<Replace me here!>',
  versions: ['latest'],
}

const examplePython: ExampleConfig = {
  title: 'Two Python versions with mise',
  description: 'Install Python 3.13 and 3.12 with mise, with 3.13 as the default python on your PATH.',
  configs: [{
    type: 'mise-tool',
    tool: 'python',
    versions: ['3.13', '3.12'],
  }]
}

const exampleGithubTool: ExampleConfig = {
  title: 'mise with Node.js and a tool from GitHub releases',
  description: 'Install mise, the current Node.js LTS and ripgrep straight from its GitHub releases, with the binary named rg.',
  configs: [
    { type: 'mise' },
    { type: 'mise-tool', tool: 'node', versions: ['lts'] },
    { type: 'mise-tool', tool: 'github:BurntSushi/ripgrep', versions: ['latest'], options: { bin: 'rg' } },
  ]
}

export class MiseToolResource extends Resource<MiseToolConfig> {
  getSettings(): ResourceSettings<MiseToolConfig> {
    return {
      id: 'mise-tool',
      operatingSystems: [OS.Darwin, OS.Linux],
      requires: ['mise'],
      dependencies: ['mise'],
      schema,
      parameterSettings: {
        versions: { stateful: new MiseToolVersionsParameter(), destroyItems: true },
        options: { canModify: true },
      },
      allowMultiple: {
        identifyingParameters: ['tool'],
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['mise-en-place', 'version-manager', 'node', 'python', 'ruby', 'go', 'java'],
        homepage: 'https://mise.jdx.dev/dev-tools/',
        defaultConfig,
        exampleConfigs: {
          example1: examplePython,
          example2: exampleGithubTool,
        },
      },
    }
  }

  async refresh(parameters: Partial<MiseToolConfig>): Promise<Partial<MiseToolConfig> | null> {
    const $ = getPty();
    if ((await $.spawnSafe('which mise')).status === SpawnStatus.ERROR) {
      return null;
    }

    const specs = await readGlobalSpecs();
    if (!specs?.some((spec) => parseToolSpec(spec)?.tool === parameters.tool)) {
      return null;
    }

    return {
      tool: parameters.tool,
      options: await readGlobalToolOptions(parameters.tool!),
    };
  }

  // The versions parameter runs right after this and installs every version with the options
  async create(_plan: CreatePlan<MiseToolConfig>): Promise<void> {}

  async modify(pc: ParameterChange<MiseToolConfig>, plan: ModifyPlan<MiseToolConfig>): Promise<void> {
    if (pc.name !== 'options') {
      return;
    }

    const { options, tool, versions } = plan.desiredConfig;
    await miseUse(versions.map((version) => buildToolSpec(tool, version, options)));
  }

  async destroy(plan: DestroyPlan<MiseToolConfig>): Promise<void> {
    const { tool } = plan.currentConfig;
    await miseUnuse(tool, tool, true);
  }
}
