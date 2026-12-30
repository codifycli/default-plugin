import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  Utils,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory, ResourceOs } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { sendApplyNoteOnce } from '../../../utils/apply-note-once.js';
import { IniTable, IniValue, isEmptyIni, isSameIniSection, readTypedIni, removeIniKeys, setIniValues } from '../ini.js';

/** A size as .wslconfig takes it: a number with a unit, e.g. 8GB, 512MB */
const SIZE_REGEX = /^\d+(?:[KMGT]B)$/i;

const wsl2Schema = z.object({
  memory: z.string().regex(SIZE_REGEX).optional()
    .describe('Most memory the WSL 2 virtual machine may use, e.g. 8GB or 512MB. Defaults to half of the machine\'s memory.'),
  processors: z.number().int().min(1).optional()
    .describe('Number of logical processors the WSL 2 virtual machine gets, e.g. 4. Defaults to all of them.'),
  swap: z.string().regex(/^(?:0|\d+(?:[KMGT]B))$/i).optional()
    .describe('Size of the swap space of the virtual machine, e.g. 4GB; 0 turns swap off. Defaults to a quarter of the memory.'),
  localhostForwarding: z.boolean().optional()
    .describe('Whether ports opened in WSL 2 can be reached from Windows on localhost (NAT networking). Defaults to true.'),
  networkingMode: z.enum(['NAT', 'mirrored', 'none', 'virtioproxy']).optional()
    .describe('How WSL 2 is networked: NAT (the default) or mirrored, which gives Linux the network interfaces of Windows (Windows 11 22H2 and later).'),
  dnsTunneling: z.boolean().optional()
    .describe('Answer DNS requests from Linux through Windows, which works better with VPNs (Windows 11 22H2 and later).'),
  firewall: z.boolean().optional()
    .describe('Apply the Windows firewall rules to WSL traffic too (Hyper-V firewall, Windows 11 22H2 and later).'),
  autoProxy: z.boolean().optional()
    .describe('Use the proxy settings of Windows in Linux (Windows 11 22H2 and later).'),
  guiApplications: z.boolean().optional()
    .describe('Run Linux apps with windows (WSLg). Defaults to true.'),
  nestedVirtualization: z.boolean().optional()
    .describe('Allow virtual machines inside WSL 2, e.g. for KVM or Android emulators (Windows 11). Defaults to true.'),
  vmIdleTimeout: z.number().int().min(0).optional()
    .describe('Milliseconds the virtual machine stays up after the last Linux program exits, e.g. 60000. Defaults to 60000.'),
}).describe('Settings of the [wsl2] section: the virtual machine every WSL 2 distribution runs in.');

const experimentalSchema = z.object({
  autoMemoryReclaim: z.enum(['disabled', 'gradual', 'dropcache']).optional()
    .describe('Give memory Linux no longer uses back to Windows: gradual (slowly, after the cache has been idle), dropcache (at once) or disabled.'),
  sparseVhd: z.boolean().optional()
    .describe('Create the virtual disks of new distributions as sparse files, so they shrink when files are deleted.'),
  hostAddressLoopback: z.boolean().optional()
    .describe('With mirrored networking, let Windows and Linux reach each other on the IP addresses of the machine.'),
  bestEffortDnsParsing: z.boolean().optional()
    .describe('With DNS tunneling, answer DNS questions it can\'t fully parse instead of dropping them.'),
}).describe('Settings of the [experimental] section: features WSL is still trying out.');

export const schema = z.object({
  wsl2: wsl2Schema.optional(),
  experimental: experimentalSchema.optional(),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/wsl/wsl-config/README.md' })
  .describe('Sets the global WSL 2 settings in %USERPROFILE%\\.wslconfig on Windows: memory and processor limits, swap, networking mode (NAT or mirrored), DNS tunneling, GUI apps and experimental features like automatic memory reclaim.');

export type WslConfigConfig = z.infer<typeof schema>;

/** The keys Codify manages in each section of .wslconfig, with their type. Other keys of the file are kept */
export const WSLCONFIG_TABLE: IniTable = {
  experimental: {
    autoMemoryReclaim: 'string',
    bestEffortDnsParsing: 'boolean',
    hostAddressLoopback: 'boolean',
    sparseVhd: 'boolean',
  },
  wsl2: {
    autoProxy: 'boolean',
    dnsTunneling: 'boolean',
    firewall: 'boolean',
    guiApplications: 'boolean',
    localhostForwarding: 'boolean',
    memory: 'string',
    nestedVirtualization: 'boolean',
    networkingMode: 'string',
    processors: 'number',
    swap: 'string',
    vmIdleTimeout: 'number',
  },
};

const SECTIONS = ['wsl2', 'experimental'] as const;
type Section = typeof SECTIONS[number];

export const WSLCONFIG_APPLY_NOTE = 'WSL reads .wslconfig when it starts. Run `wsl --shutdown` (it stops every running distribution) for the new settings to apply.';

const defaultConfig: Partial<WslConfigConfig> = {
  wsl2: {
    memory: '8GB',
    processors: 4,
  },
};

const exampleLimits: ExampleConfig = {
  title: 'Limit the memory and processors of WSL',
  description: 'Cap WSL 2 at 8 GB of memory and 4 processors, with 4 GB of swap, and give unused memory back to Windows.',
  configs: [{
    type: 'wsl-config',
    os: [ResourceOs.WINDOWS],
    wsl2: {
      memory: '8GB',
      processors: 4,
      swap: '4GB',
    },
    experimental: {
      autoMemoryReclaim: 'gradual',
      sparseVhd: true,
    },
  }],
};

const exampleMirrored: ExampleConfig = {
  title: 'Ubuntu with mirrored networking',
  description: 'Install Ubuntu on WSL and switch WSL to mirrored networking with DNS tunneling, which works better behind a corporate VPN.',
  configs: [
    {
      type: 'wsl',
      os: [ResourceOs.WINDOWS],
      distribution: 'Ubuntu',
      username: 'dev',
      password: '${{ secrets.user.WSL_PASSWORD }}',
    },
    {
      type: 'wsl-config',
      os: [ResourceOs.WINDOWS],
      wsl2: {
        networkingMode: 'mirrored',
        dnsTunneling: true,
        autoProxy: true,
      },
    },
  ],
};

export function wslConfigPath(home = os.homedir()): string {
  return path.join(home, '.wslconfig');
}

async function readFile(file: string): Promise<null | string> {
  try {
    return await fs.readFile(file, 'utf8');
  } catch {
    return null;
  }
}

export class WslConfigResource extends Resource<WslConfigConfig> {
  getSettings(): ResourceSettings<WslConfigConfig> {
    return {
      id: 'wsl-config',
      operatingSystems: [OS.Windows],
      schema,
      parameterSettings: {
        wsl2: { type: 'object', canModify: true, isEqual: isSameIniSection, primary: true },
        experimental: { type: 'object', canModify: true, isEqual: isSameIniSection },
      },
      registry: {
        category: ResourceCategory.CONTAINERS_VMS,
        keywords: ['wslconfig', 'windows', 'linux', 'memory', 'networking', 'mirrored', 'settings'],
        homepage: 'https://learn.microsoft.com/windows/wsl/wsl-config',
        defaultConfig,
        exampleConfigs: {
          example1: exampleLimits,
          example2: exampleMirrored,
        },
      },
    };
  }

  override async refresh(): Promise<Partial<WslConfigConfig> | null> {
    const text = await readFile(wslConfigPath());
    if (text === null) {
      return null;
    }

    const values = readTypedIni(text, WSLCONFIG_TABLE);
    return {
      experimental: (values.experimental ?? {}) as WslConfigConfig['experimental'],
      wsl2: (values.wsl2 ?? {}) as WslConfigConfig['wsl2'],
    };
  }

  override async create(plan: CreatePlan<WslConfigConfig>): Promise<void> {
    await this.write(plan.desiredConfig);
  }

  override async modify(pc: ParameterChange<WslConfigConfig>, plan: ModifyPlan<WslConfigConfig>): Promise<void> {
    await this.write({ [pc.name]: plan.desiredConfig[pc.name as Section] });
  }

  override async destroy(plan: DestroyPlan<WslConfigConfig>): Promise<void> {
    const file = wslConfigPath();
    let text = await readFile(file);
    if (text === null) {
      return;
    }

    for (const section of SECTIONS) {
      const keys = Object.keys(plan.currentConfig[section] ?? {});
      if (keys.length > 0) {
        text = removeIniKeys(text, section, keys);
      }
    }

    if (isEmptyIni(text)) {
      await fs.rm(file, { force: true });
      Utils.log(`Removed ${file}: Codify's settings were the only ones in it.`);
    } else {
      await fs.writeFile(file, text, 'utf8');
      Utils.log(`Removed Codify's settings from ${file}.`);
    }

    sendApplyNoteOnce(WSLCONFIG_APPLY_NOTE, 'wsl-config');
  }

  private async write(config: Partial<WslConfigConfig>): Promise<void> {
    const file = wslConfigPath();
    let text = (await readFile(file)) ?? '';
    for (const section of SECTIONS) {
      const values = config[section] as Record<string, IniValue> | undefined;
      if (values && Object.keys(values).length > 0) {
        text = setIniValues(text, section, values);
      }
    }

    await fs.writeFile(file, text, 'utf8');
    Utils.log(`Updated ${file}.`);
    sendApplyNoteOnce(WSLCONFIG_APPLY_NOTE, 'wsl-config');
  }
}
