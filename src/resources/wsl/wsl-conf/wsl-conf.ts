import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory, ResourceOs } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { sendApplyNoteOnce } from '../../../utils/apply-note-once.js';
import { shellArg } from '../../../utils/shell-escape.js';
import { IniTable, IniValue, isEmptyIni, isSameIniSection, readTypedIni, removeIniKeys, setIniValues } from '../ini.js';
import { isWsl, wslConfApplyNote } from './wsl-detect.js';

export const WSL_CONF = '/etc/wsl.conf';

const bootSchema = z.object({
  systemd: z.boolean().optional()
    .describe('Start systemd as the first process of the distro, so services (docker, snap, ssh) work like on a regular Linux machine.'),
  command: z.string().optional()
    .describe('A command run as root when the distro starts, e.g. "service docker start".'),
}).describe('Settings of the [boot] section: what runs when the distro starts.');

const automountSchema = z.object({
  enabled: z.boolean().optional()
    .describe('Mount the Windows drives (C:, D:...) under the automount root. Defaults to true.'),
  root: z.string().regex(/^\/\S*$/).optional()
    .describe('Folder the Windows drives are mounted in, e.g. / to get /c instead of /mnt/c. Defaults to /mnt/.'),
  options: z.string().optional()
    .describe('Mount options for the Windows drives, e.g. "metadata,umask=22,fmask=11" to keep Linux permissions on Windows files.'),
  mountFsTab: z.boolean().optional()
    .describe('Mount the file systems listed in /etc/fstab when the distro starts. Defaults to true.'),
}).describe('Settings of the [automount] section: how the Windows drives show up in Linux.');

const networkSchema = z.object({
  generateHosts: z.boolean().optional()
    .describe('Let WSL write /etc/hosts. Set it to false to manage /etc/hosts yourself. Defaults to true.'),
  generateResolvConf: z.boolean().optional()
    .describe('Let WSL write /etc/resolv.conf. Set it to false to use your own DNS servers. Defaults to true.'),
  hostname: z.string().regex(/^[\dA-Za-z][\dA-Za-z-]{0,62}$/).optional()
    .describe('Host name of the distro, e.g. devbox. Defaults to the Windows computer name.'),
}).describe('Settings of the [network] section.');

const interopSchema = z.object({
  enabled: z.boolean().optional()
    .describe('Allow running Windows programs (notepad.exe, code) from Linux. Defaults to true.'),
  appendWindowsPath: z.boolean().optional()
    .describe('Add the folders of the Windows PATH to the Linux PATH. Set it to false to keep Windows tools out of Linux commands. Defaults to true.'),
}).describe('Settings of the [interop] section: how Linux and Windows programs work together.');

const userSchema = z.object({
  default: z.string().regex(/^[_a-z][\w-]{0,31}$/).optional()
    .describe('The user `wsl` logs in as, e.g. dev. The user must exist in the distro.'),
}).describe('Settings of the [user] section.');

export const schema = z.object({
  boot: bootSchema.optional(),
  automount: automountSchema.optional(),
  network: networkSchema.optional(),
  interop: interopSchema.optional(),
  user: userSchema.optional(),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/wsl/wsl-conf/README.md' })
  .describe('Sets the settings of a WSL distribution in its /etc/wsl.conf: systemd at boot, how Windows drives are mounted, host name, /etc/hosts and resolv.conf generation, Windows interop and PATH, and the default user.');

export type WslConfConfig = z.infer<typeof schema>;

/** The keys Codify manages in each section of /etc/wsl.conf, with their type. Other keys of the file are kept */
export const WSLCONF_TABLE: IniTable = {
  automount: { enabled: 'boolean', mountFsTab: 'boolean', options: 'string', root: 'string' },
  boot: { command: 'string', systemd: 'boolean' },
  interop: { appendWindowsPath: 'boolean', enabled: 'boolean' },
  network: { generateHosts: 'boolean', generateResolvConf: 'boolean', hostname: 'string' },
  user: { default: 'string' },
};

const SECTIONS = ['boot', 'automount', 'network', 'interop', 'user'] as const;
type Section = typeof SECTIONS[number];

const defaultConfig: Partial<WslConfConfig> = {
  boot: { systemd: true },
};

const exampleSystemd: ExampleConfig = {
  title: 'systemd and a clean PATH in WSL',
  description: 'Start systemd in the distro so services like Docker run, and keep the Windows folders out of the Linux PATH.',
  configs: [{
    type: 'wsl-conf',
    os: [ResourceOs.LINUX],
    boot: { systemd: true },
    interop: { appendWindowsPath: false },
  }],
};

const exampleMounts: ExampleConfig = {
  title: 'Linux permissions on Windows drives',
  description: 'Mount the Windows drives at /c and /d with Linux file permissions, and give the distro its own host name.',
  configs: [{
    type: 'wsl-conf',
    os: [ResourceOs.LINUX],
    automount: {
      root: '/',
      options: 'metadata,umask=22,fmask=11',
    },
    network: { hostname: 'devbox' },
  }],
};

async function readWslConf(): Promise<null | string> {
  try {
    return await fs.readFile(WSL_CONF, 'utf8');
  } catch {
    return null;
  }
}

/** /etc/wsl.conf belongs to root: the file is written as the user, then installed there */
async function writeWslConf(text: string): Promise<void> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-wsl-conf-'));
  try {
    const file = path.join(dir, 'wsl.conf');
    await fs.writeFile(file, text, 'utf8');
    await getPty().spawn(`install -m 644 ${shellArg(file)} ${WSL_CONF}`, { requiresRoot: true });
  } finally {
    await fs.rm(dir, { force: true, recursive: true });
  }
}

export class WslConfResource extends Resource<WslConfConfig> {
  getSettings(): ResourceSettings<WslConfConfig> {
    return {
      id: 'wsl-conf',
      operatingSystems: [OS.Linux],
      schema,
      parameterSettings: {
        boot: { type: 'object', canModify: true, isEqual: isSameIniSection, primary: true },
        automount: { type: 'object', canModify: true, isEqual: isSameIniSection },
        network: { type: 'object', canModify: true, isEqual: isSameIniSection },
        interop: { type: 'object', canModify: true, isEqual: isSameIniSection, primary: true },
        user: { type: 'object', canModify: true, isEqual: isSameIniSection },
      },
      registry: {
        category: ResourceCategory.CONTAINERS_VMS,
        keywords: ['windows', 'systemd', 'automount', 'interop', 'distro', 'settings', 'subsystem'],
        homepage: 'https://learn.microsoft.com/windows/wsl/wsl-config',
        defaultConfig,
        exampleConfigs: {
          example1: exampleSystemd,
          example2: exampleMounts,
        },
      },
    };
  }

  override async validate(): Promise<void> {
    if (!(await isWsl())) {
      throw new Error('wsl-conf only applies inside a WSL distribution: /etc/wsl.conf is read by WSL when the distro starts. This machine isn\'t running under WSL.');
    }
  }

  override async refresh(): Promise<Partial<WslConfConfig> | null> {
    const text = await readWslConf();
    if (text === null) {
      return null;
    }

    const values = readTypedIni(text, WSLCONF_TABLE);
    return Object.fromEntries(SECTIONS.map((section) => [section, values[section] ?? {}])) as Partial<WslConfConfig>;
  }

  override async create(plan: CreatePlan<WslConfConfig>): Promise<void> {
    await this.write(plan.desiredConfig);
  }

  override async modify(pc: ParameterChange<WslConfConfig>, plan: ModifyPlan<WslConfConfig>): Promise<void> {
    await this.write({ [pc.name]: plan.desiredConfig[pc.name as Section] });
  }

  override async destroy(plan: DestroyPlan<WslConfConfig>): Promise<void> {
    let text = await readWslConf();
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
      await getPty().spawn(`rm -f ${WSL_CONF}`, { requiresRoot: true });
      Utils.log(`Removed ${WSL_CONF}: Codify's settings were the only ones in it.`);
    } else {
      await writeWslConf(text);
      Utils.log(`Removed Codify's settings from ${WSL_CONF}.`);
    }

    sendApplyNoteOnce(wslConfApplyNote(process.env.WSL_DISTRO_NAME), 'wsl-conf');
  }

  private async write(config: Partial<WslConfConfig>): Promise<void> {
    let text = (await readWslConf()) ?? '';
    for (const section of SECTIONS) {
      const values = config[section] as Record<string, IniValue> | undefined;
      if (values && Object.keys(values).length > 0) {
        text = setIniValues(text, section, values);
      }
    }

    await writeWslConf(text);
    Utils.log(`Updated ${WSL_CONF}.`);
    sendApplyNoteOnce(wslConfApplyNote(process.env.WSL_DISTRO_NAME), 'wsl-conf');
  }
}
