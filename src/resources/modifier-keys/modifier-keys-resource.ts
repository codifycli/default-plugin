import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { shellArg } from '../../utils/shell-escape.js';
import { usesMemoryBackend } from '../gnome/gnome-settings/gsettings.js';
import {
  CAPS_LOCK_TARGETS,
  LAUNCH_AGENT_LABEL,
  LinuxKeyboardBackend,
  Remaps,
  SWAPS,
  findConflict,
  formatGsettingsStringArray,
  fromHidMappings,
  fromXkbOptions,
  hidutilJson,
  isEmpty,
  launchAgentPlist,
  linuxBackendFor,
  mergeRemaps,
  nameLike,
  parseGsettingsStringArray,
  parseKxkbOptions,
  parseLaunchAgent,
  replaceXkbOptions,
  toHidMappings,
} from './keymap.js';

export const schema = z.object({
  capsLock: z.enum(CAPS_LOCK_TARGETS).optional()
    .describe('What Caps Lock does instead: "control", "escape", "super" (the Windows key, Command on a Mac; "command" works too) or "backspace". The key it becomes keeps working too. Leave it out to keep Caps Lock as it is.'),
  swap: z.array(z.enum(SWAPS)).optional()
    .describe('Pairs of keys that trade places. Use the names on your keyboard: on a PC keyboard (Linux) "super-control" swaps the Windows key and Ctrl, "alt-super" Alt and the Windows key, "alt-control" Alt and Ctrl; on a Mac "command-control", "option-command" and "option-control" do the same with the Mac names. Both sets work on both systems (Super is Command, Alt is Option). "capsLock-control" and "capsLock-escape" swap Caps Lock. Modifier swaps apply to the left and right keys. A key can only be in one swap, and not in a swap when capsLock is set.'),
}).superRefine((config, ctx) => {
  const conflict = findConflict(config);
  if (conflict) {
    ctx.addIssue({ code: 'custom', message: conflict });
  }
}).meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/modifier-keys/README.md' })
  .describe('Remaps modifier keys on macOS and Linux: swap Ctrl and the Windows (Super) key, Alt and Super, Command and Control on a Mac, or turn Caps Lock into Control or Escape. Uses hidutil with a login item on macOS and XKB options on GNOME and KDE Plasma.');

export type ModifierKeysConfig = z.infer<typeof schema>;

const launchAgentPath = () => path.join(os.homedir(), 'Library', 'LaunchAgents', `${LAUNCH_AGENT_LABEL}.plist`);

// ---- macOS ----

async function readMacRemaps(): Promise<Remaps> {
  try {
    return fromHidMappings(parseLaunchAgent(await fs.readFile(launchAgentPath(), 'utf8')));
  } catch {
    return {};
  }
}

async function writeMacRemaps(remaps: Remaps): Promise<void> {
  const $ = getPty();
  const mappings = toHidMappings(remaps);

  // Applies now, until the next restart
  await $.spawn(`/usr/bin/hidutil property --set ${shellArg(hidutilJson(mappings))}`);

  const agent = launchAgentPath();
  if (isEmpty(remaps)) {
    await fs.rm(agent, { force: true });
    return;
  }

  // The LaunchAgent applies them again at every login
  await fs.mkdir(path.dirname(agent), { recursive: true });
  await fs.writeFile(agent, launchAgentPlist(mappings), 'utf8');
}

// ---- Linux ----

const GNOME_SCHEMA = 'org.gnome.desktop.input-sources';

async function kdeConfigTool(prefix: 'kreadconfig' | 'kwriteconfig'): Promise<null | string> {
  const $ = getPty();
  for (const tool of [`${prefix}6`, `${prefix}5`]) {
    const { status } = await $.spawnSafe(`command -v ${tool}`);
    if (status === SpawnStatus.SUCCESS) return tool;
  }

  return null;
}

async function readXkbOptions(backend: LinuxKeyboardBackend): Promise<string[]> {
  const $ = getPty();
  if (backend === 'gnome') {
    const { data, status } = await $.spawnSafe(`gsettings get ${GNOME_SCHEMA} xkb-options`);
    return status === SpawnStatus.SUCCESS ? parseGsettingsStringArray(data) : [];
  }

  const tool = await kdeConfigTool('kreadconfig');
  if (!tool) return [];
  const { data, status } = await $.spawnSafe(`${tool} --file kxkbrc --group Layout --key Options`);
  return status === SpawnStatus.SUCCESS ? parseKxkbOptions(data) : [];
}

async function writeXkbOptions(backend: LinuxKeyboardBackend, options: string[]): Promise<void> {
  const $ = getPty();
  if (backend === 'gnome') {
    const { data } = await $.spawn(`gsettings set ${GNOME_SCHEMA} xkb-options ${formatGsettingsStringArray(options)}`);
    if (usesMemoryBackend(data)) {
      throw new Error('gsettings could not save the key remaps because there is no desktop session. Run Codify from a terminal inside your GNOME session.');
    }

    Utils.log('Saved the key remaps in GNOME\'s keyboard settings (xkb-options). If the keys still act the old way, log out and back in.');
    return;
  }

  const tool = await kdeConfigTool('kwriteconfig');
  if (!tool) {
    throw new Error('kwriteconfig6 (or kwriteconfig5) was not found, so the KDE keyboard settings can\'t be changed.');
  }

  await $.spawn(`${tool} --file kxkbrc --group Layout --key Options ${shellArg(options.join(','))}`);
  await $.spawn(`${tool} --file kxkbrc --group Layout --key ResetOldOptions true`);

  // Asks Plasma to reload the keyboard settings now. Without it they apply at the next login.
  const reload = await $.spawnSafe('dbus-send --session --type=signal --reply-timeout=100 --dest=org.kde.keyboard /Layouts org.kde.keyboard.reloadConfig');
  if (reload.status === SpawnStatus.ERROR) {
    Utils.log('Saved the key remaps in ~/.config/kxkbrc. Log out and back in for them to take effect.');
  }
}

function linuxBackend(): LinuxKeyboardBackend | null {
  return linuxBackendFor(process.env.XDG_CURRENT_DESKTOP);
}

function requireLinuxBackend(): LinuxKeyboardBackend {
  const backend = linuxBackend();
  if (!backend) {
    const desktop = process.env.XDG_CURRENT_DESKTOP;
    throw new Error(`modifier-keys works with the GNOME and KDE Plasma desktops on Linux, and the current desktop is ${desktop ? `"${desktop}"` : 'unknown (no XDG_CURRENT_DESKTOP)'}. Run Codify from a terminal inside your desktop session.`);
  }

  return backend;
}

// ---- Both ----

async function readRemaps(): Promise<Remaps> {
  if (Utils.isMacOS()) {
    return readMacRemaps();
  }

  const backend = linuxBackend();
  return backend ? fromXkbOptions(await readXkbOptions(backend)) : {};
}

async function writeRemaps(remaps: Remaps): Promise<void> {
  if (Utils.isMacOS()) {
    await writeMacRemaps(remaps);
    return;
  }

  const backend = requireLinuxBackend();
  const existing = await readXkbOptions(backend);
  await writeXkbOptions(backend, replaceXkbOptions(existing, remaps));
}

// ---- Resource ----

const defaultConfig: Partial<ModifierKeysConfig> = {
  swap: ['command-control'],
};

const exampleMacLikePc: ExampleConfig = {
  title: 'PC style modifier keys on a Mac',
  description: 'Swap Command and Control so copy, paste and other shortcuts sit under the same fingers as on a Windows or Linux keyboard, and make Caps Lock an extra Escape key.',
  configs: [{
    type: 'modifier-keys',
    capsLock: 'escape',
    swap: ['command-control'],
  }],
};

const exampleCapsControl: ExampleConfig = {
  title: 'Caps Lock as Control on Mac and Linux',
  description: 'Turn Caps Lock into Control on every machine, the classic setup for Emacs and terminal users, and swap Alt and the Windows (Super) key on Linux so Super sits next to the space bar like Command on a Mac.',
  configs: [
    {
      type: 'modifier-keys',
      os: ['macOS'],
      capsLock: 'control',
    },
    {
      type: 'modifier-keys',
      os: ['linux'],
      capsLock: 'control',
      swap: ['alt-super'],
    },
  ],
};

export class ModifierKeysResource extends Resource<ModifierKeysConfig> {
  getSettings(): ResourceSettings<ModifierKeysConfig> {
    return {
      id: 'modifier-keys',
      operatingSystems: [OS.Darwin, OS.Linux],
      schema,
      parameterSettings: {
        capsLock: { canModify: true, primary: true },
        // The declared list is the whole list: a swap left out of it is undone
        swap: { canModify: true, filterInStatelessMode: false, primary: true },
      },
      registry: {
        category: ResourceCategory.SYSTEM_DESKTOP,
        keywords: ['keyboard', 'remap', 'keymap', 'caps-lock', 'ctrl', 'cmd', 'super', 'alt', 'hidutil', 'xkb', 'swap'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleMacLikePc,
          example2: exampleCapsControl,
        },
      },
    };
  }

  override async refresh(parameters: Partial<ModifierKeysConfig>): Promise<Partial<ModifierKeysConfig> | null> {
    const remaps = await readRemaps();
    // Read back with the names the config uses (super-control and command-control are the same swap)
    return isEmpty(remaps) ? null : nameLike(remaps, parameters, !Utils.isMacOS());
  }

  override async create(plan: CreatePlan<ModifierKeysConfig>): Promise<void> {
    await this.apply(plan.desiredConfig);
  }

  override async modify(_pc: ParameterChange<ModifierKeysConfig>, plan: ModifyPlan<ModifierKeysConfig>): Promise<void> {
    // Called once per changed parameter: write the whole result each time (the outcome is the same)
    await this.apply(plan.desiredConfig ?? {});
  }

  override async destroy(_plan: DestroyPlan<ModifierKeysConfig>): Promise<void> {
    await writeRemaps({});
  }

  private async apply(desired: Partial<ModifierKeysConfig>): Promise<void> {
    const merged = mergeRemaps(await readRemaps(), desired);
    await writeRemaps(merged);
  }
}
