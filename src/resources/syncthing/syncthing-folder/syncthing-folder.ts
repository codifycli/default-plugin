import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  getPty,
  z,
  SpawnStatus,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import os from 'node:os';
import path from 'node:path';

import { shellArg } from '../../../utils/shell-escape.js';
import { isDaemonRunning } from '../syncthing-utils.js';
import { exampleSyncthingConfigs } from '../examples.js';

const FOLDER_TYPES = ['sendreceive', 'sendonly', 'receiveonly', 'receiveencrypted'] as const;

const schema = z
  .object({
    id: z
      .string()
      .describe('Folder ID, the same on every device that shares the folder (e.g. "my-docs").'),
    path: z
      .string()
      .describe('Absolute path of the local folder to sync.'),
    label: z
      .string()
      .optional()
      .describe('Name to show for the folder.'),
    folderType: z
      .enum(FOLDER_TYPES)
      .optional()
      .describe('Sync direction: sendreceive (default), sendonly, receiveonly or receiveencrypted.'),
    devices: z
      .array(z.string())
      .optional()
      .describe('IDs of the devices to share the folder with.'),
    fsWatcherEnabled: z
      .boolean()
      .optional()
      .meta({ title: 'Watch for changes' })
      .describe('Watch the folder for changes instead of waiting for the next scan. Defaults to true.'),
    rescanIntervalS: z
      .number()
      .int()
      .min(0)
      .optional()
      .describe('Seconds between full scans of the folder. Defaults to 3600.'),
    maxConflicts: z
      .number()
      .int()
      .min(-1)
      .optional()
      .describe('How many conflict copies to keep per file. -1 means unlimited, 0 turns them off.'),
    paused: z
      .boolean()
      .optional()
      .describe('Pause syncing this folder without removing it. Defaults to false.'),
  })
  
  .describe('Shares a local folder through Syncthing with the devices you list, and sets its label and sync direction.');

export type SyncthingFolderConfig = z.infer<typeof schema>;

const defaultConfig: Partial<SyncthingFolderConfig> = {
  folderType: 'sendreceive',
  fsWatcherEnabled: true,
  rescanIntervalS: 3600,
  maxConflicts: 10,
  paused: false,
}

const exampleConfig: ExampleConfig = {
  title: 'Example Syncthing folder',
  description: 'Share a local directory with one or more peer devices. Uses sendreceive mode so changes flow in both directions, with filesystem watching for fast change detection.',
  configs: [{
    type: 'syncthing-folder',
    id: 'my-docs',
    path: '~/Documents',
    label: 'My Documents',
    folderType: 'sendreceive',
    devices: ['<Replace with device ID>'],
    fsWatcherEnabled: true,
    rescanIntervalS: 3600,
    maxConflicts: 10,
    paused: false,
  }]
}

/** Raw JSON shape returned by `syncthing cli config folders <id>` */
interface RawFolder {
  id: string;
  label: string;
  path: string;
  type: string;
  devices: Array<{ deviceID: string }>;
  fsWatcherEnabled: boolean;
  rescanIntervalS: number;
  maxConflicts: number;
  paused: boolean;
}

export class SyncthingFolderResource extends Resource<SyncthingFolderConfig> {
  getSettings(): ResourceSettings<SyncthingFolderConfig> {
    return {
      id: 'syncthing-folder',
      operatingSystems: [OS.Darwin, OS.Linux],
      dependencies: ['syncthing'],
      schema,
      allowMultiple: {
        identifyingParameters: ['id'],
      },
      parameterSettings: {
        path: { type: 'directory', canModify: false },
        label: { type: 'string', canModify: true, primary: true },
        folderType: { type: 'string', canModify: true },
        devices: { type: 'array', canModify: true, primary: true },
        fsWatcherEnabled: { type: 'boolean', canModify: true },
        rescanIntervalS: { type: 'number', canModify: true },
        maxConflicts: { type: 'number', canModify: true },
        paused: { type: 'boolean', canModify: true },
      },
      registry: {
        category: ResourceCategory.UTILITIES,
        keywords: ['sync', 'files'],
        homepage: 'https://syncthing.net',
        defaultConfig,
        exampleConfigs: {
          example1: exampleConfig,
          ...exampleSyncthingConfigs
        },
      },
    };
  }

  async refresh(
    params: Partial<SyncthingFolderConfig>
  ): Promise<Partial<SyncthingFolderConfig> | null> {
    if (!(await isDaemonRunning())) {
      return null;
    }

    const raw = await this.fetchFolder(params.id!);
    if (!raw) {
      return null;
    }

    return folderFromRaw(raw);
  }

  async create(plan: CreatePlan<SyncthingFolderConfig>): Promise<void> {
    const $ = getPty();
    const config = plan.desiredConfig;

    // Syncthing 1.x makes a "default" folder (~/Sync) the first time it starts, which can happen between the plan
    // and the apply. Adding a folder with an ID that exists fails, so take the existing one over when it's the same
    // folder.
    const existing = await this.fetchFolder(config.id, { interactive: true });
    if (existing) {
      if (!isSamePath(existing.path, config.path)) {
        throw new Error(`Syncthing already has a folder with the ID "${config.id}" at ${existing.path}, not ${config.path}. `
          + 'Use another folder ID, or remove that folder in Syncthing first.');
      }

      await this.updateExisting(config, existing);
      return;
    }

    const args = buildFolderAddArgs(config);
    await $.spawn(`syncthing cli config folders add ${args}`, { interactive: true });

    // Share with each specified device
    for (const deviceId of config.devices ?? []) {
      await $.spawn(
        `syncthing cli config folders ${shellArg(config.id)} devices add --device-id ${shellArg(deviceId)}`,
        { interactive: true }
      );
    }
  }

  async modify(
    pc: ParameterChange<SyncthingFolderConfig>,
    plan: ModifyPlan<SyncthingFolderConfig>
  ): Promise<void> {
    const $ = getPty();
    const { id } = plan.desiredConfig;

    if (pc.name === 'devices') {
      await this.reconcileDevices(id, plan.currentConfig.devices ?? [], plan.desiredConfig.devices ?? []);
      return;
    }

    const cliPath = folderOptionCliPath(pc.name as keyof SyncthingFolderConfig);
    const value = plan.desiredConfig[pc.name as keyof SyncthingFolderConfig];

    if (cliPath && value !== undefined) {
      await $.spawn(`syncthing cli config folders ${shellArg(id)} ${cliPath} set ${shellArg(String(value))}`, {
        interactive: true,
      });
    }
  }

  async destroy(plan: DestroyPlan<SyncthingFolderConfig>): Promise<void> {
    const $ = getPty();
    await $.spawn(`syncthing cli config folders ${shellArg(plan.currentConfig.id)} delete`, {
      interactive: true,
    });
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  /** Sets the declared options and adds the declared devices of a folder that already exists */
  private async updateExisting(config: SyncthingFolderConfig, existing: RawFolder): Promise<void> {
    const $ = getPty();
    const current = existing.devices.map((d) => d.deviceID);

    for (const deviceId of (config.devices ?? []).filter((d) => !current.includes(d))) {
      await $.spawn(
        `syncthing cli config folders ${shellArg(config.id)} devices add --device-id ${shellArg(deviceId)}`,
        { interactive: true }
      );
    }

    for (const key of Object.keys(config) as Array<keyof SyncthingFolderConfig>) {
      const cliPath = folderOptionCliPath(key);
      const value = config[key];
      if (cliPath && value !== undefined) {
        await $.spawn(`syncthing cli config folders ${shellArg(config.id)} ${cliPath} set ${shellArg(String(value))}`, {
          interactive: true,
        });
      }
    }
  }

  private async fetchFolder(folderId: string, options?: { interactive?: boolean }): Promise<RawFolder | null> {
    const $ = getPty();

    const { status, data } = await $.spawnSafe(`syncthing cli config folders ${shellArg(folderId)} dump-json`, options);
    if (status !== SpawnStatus.SUCCESS) {
      return null;
    }

    try {
      return JSON.parse(data) as RawFolder;
    } catch {
      return null;
    }
  }

  private async reconcileDevices(
    folderId: string,
    current: string[],
    desired: string[]
  ): Promise<void> {
    const $ = getPty();

    const toAdd = desired.filter((d) => !current.includes(d));
    const toRemove = current.filter((c) => !desired.includes(c));

    for (const deviceId of toAdd) {
      await $.spawn(
        `syncthing cli config folders ${shellArg(folderId)} devices add --device-id ${shellArg(deviceId)}`,
        { interactive: true }
      );
    }

    for (const deviceId of toRemove) {
      await $.spawn(
        `syncthing cli config folders ${shellArg(folderId)} devices ${shellArg(deviceId)} delete`,
        { interactive: true }
      );
    }
  }
}

// ── Pure helpers ─────────────────────────────────────────────────────────────

/** Syncthing stores paths as written (`~/Sync` or absolute), so compare them expanded */
export function isSamePath(a: string, b: string): boolean {
  const expand = (p: string) => path.resolve(p.replace(/^~(?=$|\/)/, os.homedir())).replace(/\/+$/, '');
  return expand(a) === expand(b);
}

function folderFromRaw(raw: RawFolder): Partial<SyncthingFolderConfig> {
  return {
    id: raw.id,
    label: raw.label || undefined,
    path: raw.path,
    folderType: raw.type as SyncthingFolderConfig['folderType'],
    devices: raw.devices.map((d) => d.deviceID),
    fsWatcherEnabled: raw.fsWatcherEnabled,
    rescanIntervalS: raw.rescanIntervalS,
    maxConflicts: raw.maxConflicts,
    paused: raw.paused,
  };
}

function folderOptionCliPath(key: keyof SyncthingFolderConfig): string | undefined {
  const map: Partial<Record<keyof SyncthingFolderConfig, string>> = {
    label: 'label',
    folderType: 'type',
    fsWatcherEnabled: 'fswatcher-enabled',
    rescanIntervalS: 'rescan-intervals',
    maxConflicts: 'maxConflicts',
    paused: 'paused',
  };
  return map[key];
}

function buildFolderAddArgs(config: Partial<SyncthingFolderConfig>): string {
  const parts: string[] = [];

  if (config.id) parts.push(`--id ${shellArg(config.id)}`);
  if (config.path) parts.push(`--path ${shellArg(config.path)}`);
  if (config.label) parts.push(`--label ${shellArg(config.label)}`);
  if (config.folderType) parts.push(`--type ${shellArg(config.folderType)}`);
  if (config.fsWatcherEnabled !== undefined)
    parts.push(config.fsWatcherEnabled ? '--fswatcher-enabled' : '--fswatcher-enabled=false');
  if (config.rescanIntervalS !== undefined)
    parts.push(`--rescan-intervals ${config.rescanIntervalS}`);
  if (config.maxConflicts !== undefined) parts.push(`--max-conflicts ${config.maxConflicts}`);
  if (config.paused !== undefined) parts.push(`--paused=${config.paused}`);

  return parts.join(' ');
}
