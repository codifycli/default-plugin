import {
  ApplyNotes,
  CodifyCliSender,
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  getPty,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { downloadFile } from '../../../utils/download.js';
import { shellArg } from '../../../utils/shell-escape.js';
import { findCondaDirectory, requireConda } from './conda-directory.js';
import { CONDA_SHELLS, miniforgeDirectory, miniforgeUrl } from './conda-utils.js';
import { EnvironmentsParameter } from './environments-parameter.js';

export const schema = z.object({
  environments: z.array(z.object({
    name: z.string()
      .regex(/^(?!(?:base|root)$)[\w.][\w.-]*$/)
      .describe('Name of the environment, used with conda activate <name>. "base" is conda\'s own environment and can\'t be managed.'),
    packages: z.array(z.string().regex(/^\w[^\n\r]*$/))
      .optional()
      .describe('conda packages to install, with an optional version, e.g. ["python=3.13", "pytorch", "numpy>=2"]. Include python if you want to run Python in it.'),
    channels: z.array(z.string().regex(/^[\w/][^\s]*$/))
      .optional()
      .describe('Extra channels to look for packages in before conda-forge, e.g. ["bioconda"]. Only used while installing.'),
  }).describe('A conda environment.'))
    .optional()
    .describe('Environments to create, each with its own Python and packages, e.g. [{ "name": "ml", "packages": ["python=3.13", "pytorch", "jupyterlab"] }]. Packages you installed yourself stay.'),
  autoActivateBase: z.boolean()
    .optional()
    .describe('Whether every new terminal starts inside conda\'s base environment, with (base) in the prompt. conda does this unless you set it to false.'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/python/conda/README.md' })
  .describe('Installs conda (Miniforge), the package and environment manager for data science and machine learning, sets up your shell for conda activate, and creates environments with their Python version and packages like PyTorch, NumPy or JupyterLab.');

export type CondaConfig = z.infer<typeof schema>;

const defaultConfig: Partial<CondaConfig> = {
  environments: [],
  autoActivateBase: false,
};

const exampleDataScience: ExampleConfig = {
  title: 'conda with a data science environment',
  description: 'Install conda and create an environment with Python 3.13, JupyterLab and pandas. New terminals keep your normal prompt until you activate it.',
  configs: [{
    type: 'conda',
    autoActivateBase: false,
    environments: [
      { name: 'data-science', packages: ['python=3.13', 'jupyterlab', 'pandas', 'matplotlib', 'scikit-learn'] },
    ],
  }],
};

const exampleTeams: ExampleConfig = {
  title: 'Separate environments for machine learning and bioinformatics',
  description: 'Create one environment with PyTorch, built for your graphics card when you have an NVIDIA one, and one with command line tools from the bioconda channel, then add VS Code to work in them.',
  configs: [
    {
      type: 'conda',
      autoActivateBase: false,
      environments: [
        { name: 'ml', packages: ['python=3.13', 'pytorch', 'torchvision', 'ipykernel'] },
        { name: 'genomics', packages: ['samtools', 'bwa'], channels: ['bioconda'] },
      ],
    },
    { type: 'vscode', extensions: ['ms-python.python', 'ms-toolsai.jupyter'] },
  ],
};

export class CondaResource extends Resource<CondaConfig> {
  getSettings(): ResourceSettings<CondaConfig> {
    return {
      id: 'conda',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        environments: { stateful: new EnvironmentsParameter(), order: 1, primary: true, destroyItems: true },
        autoActivateBase: { type: 'boolean', canModify: true },
      },
      registry: {
        category: ResourceCategory.LANGUAGES_RUNTIMES,
        keywords: ['python', 'miniforge', 'miniconda', 'anaconda', 'mamba', 'conda-forge', 'virtualenv', 'pytorch', 'cuda', 'jupyter', 'bioconda'],
        homepage: 'https://conda-forge.org',
        alternatives: ['uv'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleDataScience,
          example2: exampleTeams,
        },
      },
    };
  }

  override async refresh(): Promise<Partial<CondaConfig> | null> {
    const directory = await findCondaDirectory();
    return directory ? { autoActivateBase: await readAutoActivate(path.join(directory, 'bin', 'conda')) } : null;
  }

  override async create(plan: CreatePlan<CondaConfig>): Promise<void> {
    const $ = getPty();
    const directory = miniforgeDirectory(os.homedir());

    const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-conda-'));
    try {
      const installer = path.join(temporaryDir, 'miniforge.sh');
      await downloadFile(miniforgeUrl(Utils.isMacOS() ? 'MacOSX' : 'Linux', await Utils.isArmArch()), installer);
      // -b: no questions (and no changes to the shell startup file), -p: where to
      await $.spawn(`bash ${shellArg(installer)} -b -p ${shellArg(directory)}`);
    } finally {
      await fs.rm(temporaryDir, { recursive: true, force: true });
    }

    await initShell(path.join(directory, 'bin', 'conda'));
    if (plan.desiredConfig.autoActivateBase !== undefined) {
      await setAutoActivate(plan.desiredConfig.autoActivateBase);
    }
  }

  override async modify(pc: ParameterChange<CondaConfig>, _plan: ModifyPlan<CondaConfig>): Promise<void> {
    if (pc.name === 'autoActivateBase') {
      await setAutoActivate(pc.newValue as boolean | undefined);
    }
  }

  override async destroy(_plan: DestroyPlan<CondaConfig>): Promise<void> {
    const $ = getPty();
    const directory = await findCondaDirectory();
    if (!directory) return;

    if (directory !== miniforgeDirectory(os.homedir())) {
      Utils.log(`Leaving ${directory}: conda was installed there by something other than Codify. Run conda init --reverse, then remove it the way you installed it. Its environments go with it.`);
      return;
    }

    const shell = Utils.getShell();
    if (shell && CONDA_SHELLS.includes(shell)) {
      await $.spawnSafe(`${shellArg(path.join(directory, 'bin', 'conda'))} init --reverse ${shell}`);
    }

    await fs.rm(directory, { recursive: true, force: true });
    Utils.log('Kept your conda settings (~/.condarc). Delete the file to remove them.');
  }
}

/** Adds conda's hook to the shell startup file, which `conda activate` needs */
async function initShell(conda: string): Promise<void> {
  const shell = Utils.getShell();
  if (!shell || !CONDA_SHELLS.includes(shell)) {
    Utils.log(`Skipping conda's shell setup: Codify sets up ${CONDA_SHELLS.join(', ')}, and your shell is ${shell ?? 'unknown'}. Run ${conda} init <shell> to add conda activate to yours.`);
    return;
  }

  Utils.log(`Adding conda's setup to your ${shell} startup file (conda init ${shell}).`);
  await getPty().spawn(`${shellArg(conda)} init ${shell}`);
  CodifyCliSender.sendApplyNote(ApplyNotes.NEW_SHELL_REQUIRED, 'conda');
}

// conda renamed auto_activate_base to auto_activate. New versions read both names, older ones only the old.
const AUTO_ACTIVATE_KEYS = ['auto_activate', 'auto_activate_base'];

async function readAutoActivate(conda: string): Promise<boolean | undefined> {
  for (const key of AUTO_ACTIVATE_KEYS) {
    const { status, data } = await getPty().spawnSafe(`${shellArg(conda)} config --show ${key}`);
    const value = status === SpawnStatus.SUCCESS ? data.match(/^auto_activate(?:_base)?:\s*(true|false)/im)?.[1] : undefined;
    if (value) return value.toLowerCase() === 'true';
  }

  return undefined;
}

async function setAutoActivate(value: boolean | undefined): Promise<void> {
  const $ = getPty();
  const conda = shellArg(await requireConda());

  // Both names in ~/.condarc would make conda complain about a duplicate
  for (const key of AUTO_ACTIVATE_KEYS) {
    await $.spawnSafe(`${conda} config --remove-key ${key}`);
  }

  if (value === undefined) return;

  const results = [];
  for (const key of AUTO_ACTIVATE_KEYS) {
    const result = await $.spawnSafe(`${conda} config --set ${key} ${value}`);
    if (result.status === SpawnStatus.SUCCESS) return;
    results.push(result.data);
  }

  throw new Error(`Unable to set whether conda activates base in new terminals.\n${results.join('\n')}`);
}
