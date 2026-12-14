import { ApplyNotes, CodifyCliSender, ExampleConfig, getPty, Resource, ResourceSettings, SpawnStatus, Utils, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory, ResourceConfig } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import * as os from 'node:os';

import { FileUtils } from '../../../utils/file-utils.js';
import { globalVersionSchema, versionsArraySchema } from '../../../utils/version-aliases.js';
import { NvmGlobalParameter } from './global-parameter.js';
import { NvmNodeVersionsParameter } from './node-versions-parameter.js';
import { shellArg } from '../../../utils/shell-escape.js';
import { untildify } from '../../../utils/untildify.js';
import { runInstallScript } from '../../../utils/download.js';

export const schema = z.object({
  nodeVersions: versionsArraySchema(['latest', 'lts'], 'Node.js versions to install (e.g. ["lts", "20"]). A partial version like 20 matches any 20.x release.').optional(),
  global: globalVersionSchema(['latest', 'lts'], 'Node.js version nvm uses by default.').optional(),
})
  .describe('Installs nvm (Node Version Manager), installs the Node.js versions you list (lts and latest included) and sets the default one.');

export type NvmConfig = z.infer<typeof schema>;

const defaultConfig: Partial<NvmConfig> = {
  nodeVersions: [],
}

const exampleLts: ExampleConfig = {
  title: 'Install Node.js LTS via nvm',
  description: 'Install nvm and set the latest LTS release as the global Node.js version.',
  configs: [{
    type: 'nvm',
    nodeVersions: ['lts'],
    global: 'lts',
  }]
}

const exampleMultiVersion: ExampleConfig = {
  title: 'Install multiple Node.js versions via nvm',
  description: 'Install nvm with multiple Node.js versions side by side, using Node.js 22 as the global default.',
  configs: [{
    type: 'nvm',
    nodeVersions: ['18', '20', '22'],
    global: '22',
  }]
}

export class NvmResource extends Resource<NvmConfig> {

  getSettings(): ResourceSettings<NvmConfig> {
    return {
      id: 'nvm',
      operatingSystems: [OS.Darwin, OS.Linux],
      requires: { linux: ['curl'] },
      schema,
      parameterSettings: {
        global: { stateful: new NvmGlobalParameter(), order: 2, primary: true },
        nodeVersions: { stateful: new NvmNodeVersionsParameter(), order: 1, primary: true, destroyItems: true },
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['node', 'nodejs', 'javascript', 'version-manager'],
        homepage: 'https://github.com/nvm-sh/nvm',
        alternatives: ['fnm', 'asdf'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleLts,
          example2: exampleMultiVersion,
        },
      },
    }
  }

  override async refresh(): Promise<Partial<NvmConfig> | null> {
    const $ = getPty()

    const nvmQuery = await $.spawnSafe('command -v nvm')
    if (nvmQuery.status === SpawnStatus.ERROR) {
      return null
    }

    return {};
  }

  override async create(): Promise<void> {
    const $ = getPty();
    // Node installer was previously used.
    const { data } = await $.spawn('echo $npm_config_prefix', { interactive: true })
    if (data.trim() !== '') {
      await FileUtils.addToStartupFile('unset npm_config_prefix');
    }

    // The installer refuses to run when NVM_DIR names a folder that doesn't exist, which happens in a shell that still
    // has NVM_DIR from an nvm that was removed (ex: after `codify destroy nvm`, or a CI image that exports it).
    // eslint-disable-next-line no-template-curly-in-string
    const { data: nvmDirOutput } = await $.spawn('echo "${NVM_DIR:-}"', { interactive: true });
    const nvmDir = nvmDirOutput.trim().split(/\r?\n/).at(-1)?.trim();
    if (nvmDir) {
      await fs.mkdir(untildify(nvmDir), { recursive: true });
    }

    // METHOD=script downloads nvm with curl. Otherwise the installer clones it with git whenever `command -v git`
    // succeeds, which on a fresh Mac is the /usr/bin/git stub that needs the Xcode Command Line Tools.
    const { data: installResult } = await runInstallScript('https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh', {
      shell: 'bash',
      interactive: true,
      env: { METHOD: 'script' },
    })

    // Nvm doesn't handle if the init string is commented out
    // This check first checks that nvm detects the init string is there but nvm itself is still not present
    const shellRc = Utils.getPrimaryShellRc();
    if (installResult.includes(`nvm source string already in ${shellRc}`)
      && (await $.spawnSafe('which nvm', { interactive: true })).status === SpawnStatus.ERROR
    ) {
      await FileUtils.addAllToStartupFile([
        'export NVM_DIR="$HOME/.nvm"',
        '[ -s "$NVM_DIR/nvm.sh" ] && \\. "$NVM_DIR/nvm.sh"'
      ])
    }

    CodifyCliSender.sendApplyNote(ApplyNotes.NEW_SHELL_REQUIRED, 'nvm');
  }

  override async destroy(): Promise<void> {
    const $ = getPty();
    // eslint-disable-next-line no-template-curly-in-string
    const { data: nvmDir } = await $.spawn('echo "${NVM_DIR:-~/.nvm}"', { interactive: true });
    await $.spawn('nvm unload', { interactive: true });
    await $.spawn(`rm -rf ${shellArg(untildify(nvmDir.trim()))}`, { cwd: os.homedir() });

    await FileUtils.removeLineFromStartupFile('export NVM_DIR="$HOME/.nvm"')
    await FileUtils.removeLineFromStartupFile('[ -s "$NVM_DIR/nvm.sh" ] && \\. "$NVM_DIR/nvm.sh"  # This loads nvm')
    await FileUtils.removeLineFromStartupFile('[ -s "$NVM_DIR/bash_completion" ] && \\. "$NVM_DIR/bash_completion"  # This loads nvm bash_completion')
  }
}
