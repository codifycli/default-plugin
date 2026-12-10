import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  SpawnStatus,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { shellArg } from '../../../utils/shell-escape.js';
import { isDaemonRunning } from '../syncthing-utils.js';
import { exampleSyncthingConfigs } from '../examples.js';

const schema = z
  .object({
    deviceId: z
      .string()
      .describe('Device ID of the other device (e.g. XXXXXXX-XXXXXXX-XXXXXXX-XXXXXXX-XXXXXXX-XXXXXXX-XXXXXXX-XXXXXXX). Syncthing shows it under Actions › Show ID.'),
    deviceName: z
      .string()
      .optional()
      .describe('Name to show for the device.'),
    addresses: z
      .array(z.string())
      .optional()
      .describe('Addresses to connect to (e.g. ["tcp://192.168.1.10:22000"]). Defaults to ["dynamic"], which finds the device automatically.'),
    autoAcceptFolders: z
      .boolean()
      .optional()
      .describe('Accept folders this device shares without asking. Defaults to false.'),
    paused: z
      .boolean()
      .optional()
      .describe('Pause syncing with this device without removing it. Defaults to false.'),
    compression: z
      .enum(['always', 'metadata', 'never'])
      .optional()
      .describe('What to compress when sending to this device. Defaults to metadata.'),
    maxSendKbps: z
      .number()
      .int()
      .min(0)
      .optional()
      .describe('Upload limit to this device in KiB/s. 0 means unlimited.'),
    maxRecvKbps: z
      .number()
      .int()
      .min(0)
      .optional()
      .describe('Download limit from this device in KiB/s. 0 means unlimited.'),
  })
  
  .describe('Adds another device to Syncthing by its device ID, so folders can be shared with it.');

export type SyncthingDeviceConfig = z.infer<typeof schema>;

const defaultConfig: Partial<SyncthingDeviceConfig> = {
  addresses: ['dynamic'],
  autoAcceptFolders: false,
  paused: false,
  compression: 'metadata',
}

const exampleConfig: ExampleConfig = {
  title: 'Example Syncthing device',
  description: 'Add a remote peer device by its device ID. Use dynamic addressing for automatic discovery, metadata compression, and auto-accept any folders the peer shares.',
  configs: [{
    type: 'syncthing-device',
    deviceId: '<Replace me here!>',
    deviceName: 'My Laptop',
    addresses: ['dynamic'],
    autoAcceptFolders: true,
    paused: false,
    compression: 'metadata',
  }]
}

/** Raw JSON shape returned by `syncthing cli config devices <id>` */
interface RawDevice {
  deviceID: string;
  name: string;
  addresses: string[];
  compression: string;
  autoAcceptFolders: boolean;
  paused: boolean;
  maxSendKbps: number;
  maxRecvKbps: number;
}

export class SyncthingDeviceResource extends Resource<SyncthingDeviceConfig> {
  getSettings(): ResourceSettings<SyncthingDeviceConfig> {
    return {
      id: 'syncthing-device',
      operatingSystems: [OS.Darwin, OS.Linux],
      dependencies: ['syncthing'],
      schema,
      allowMultiple: {
        identifyingParameters: ['deviceId'],
      },
      parameterSettings: {
        deviceName: { type: 'string', canModify: true, primary: true },
        addresses: { type: 'array', canModify: true },
        autoAcceptFolders: { type: 'boolean', canModify: true },
        paused: { type: 'boolean', canModify: true },
        compression: { type: 'string', canModify: true },
        maxSendKbps: { type: 'number', canModify: true },
        maxRecvKbps: { type: 'number', canModify: true },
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
    params: Partial<SyncthingDeviceConfig>
  ): Promise<Partial<SyncthingDeviceConfig> | null> {
    if (!(await isDaemonRunning())) {
      return null;
    }

    const raw = await this.fetchDevice(params.deviceId!);
    if (!raw) {
      return null;
    }

    return deviceFromRaw(raw);
  }

  async create(plan: CreatePlan<SyncthingDeviceConfig>): Promise<void> {
    const $ = getPty();
    const { deviceId, deviceName, addresses, autoAcceptFolders, paused, compression, maxSendKbps, maxRecvKbps } =
      plan.desiredConfig;

    const args = buildDeviceAddArgs({ deviceId, deviceName, addresses, autoAcceptFolders, paused, compression, maxSendKbps, maxRecvKbps });
    await $.spawn(`syncthing cli config devices add ${args}`, { interactive: true });
  }

  async modify(
    pc: ParameterChange<SyncthingDeviceConfig>,
    plan: ModifyPlan<SyncthingDeviceConfig>
  ): Promise<void> {
    const $ = getPty();
    const { deviceId } = plan.desiredConfig;
    const value = plan.desiredConfig[pc.name as keyof SyncthingDeviceConfig];

    const cliPath = deviceOptionCliPath(pc.name as keyof SyncthingDeviceConfig);
    if (cliPath && value !== undefined) {
      await $.spawn(`syncthing cli config devices ${shellArg(deviceId)} ${cliPath} set ${shellArg(String(value))}`, {
        interactive: true,
      });
    }
  }

  async destroy(plan: DestroyPlan<SyncthingDeviceConfig>): Promise<void> {
    const $ = getPty();
    await $.spawn(`syncthing cli config devices ${shellArg(plan.currentConfig.deviceId)} delete`, {
      interactive: true,
    });
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  private async fetchDevice(deviceId: string): Promise<RawDevice | null> {
    const $ = getPty();

    // First verify the device ID is in the configured list
    const { status: listStatus, data: listData } = await $.spawnSafe(
      'syncthing cli config devices list'
    );
    if (listStatus !== SpawnStatus.SUCCESS) {
      return null;
    }

    const ids = listData.split('\n').map((s) => s.trim()).filter(Boolean);

    if (!ids.includes(deviceId)) {
      return null;
    }

    // Fetch the full device configuration
    const { status, data } = await $.spawnSafe(`syncthing cli config devices ${shellArg(deviceId)} dump-json`);
    if (status !== SpawnStatus.SUCCESS) {
      return null;
    }

    try {
      return JSON.parse(data) as RawDevice;
    } catch {
      return null;
    }
  }
}

// ── Pure helpers ─────────────────────────────────────────────────────────────

function deviceFromRaw(raw: RawDevice): Partial<SyncthingDeviceConfig> {
  return {
    deviceId: raw.deviceID,
    deviceName: raw.name || undefined,
    addresses: raw.addresses,
    compression: raw.compression as SyncthingDeviceConfig['compression'],
    autoAcceptFolders: raw.autoAcceptFolders,
    paused: raw.paused,
    maxSendKbps: raw.maxSendKbps,
    maxRecvKbps: raw.maxRecvKbps,
  };
}

function deviceOptionCliPath(key: keyof SyncthingDeviceConfig): string | undefined {
  const map: Partial<Record<keyof SyncthingDeviceConfig, string>> = {
    deviceName: 'name',
    autoAcceptFolders: 'autoAcceptFolders',
    paused: 'paused',
    compression: 'compression',
    maxSendKbps: 'maxSendKbps',
    maxRecvKbps: 'maxRecvKbps',
  };
  return map[key];
}

function buildDeviceAddArgs(config: Partial<SyncthingDeviceConfig>): string {
  const parts: string[] = [];

  if (config.deviceId) parts.push(`--device-id ${shellArg(config.deviceId)}`);
  if (config.deviceName) parts.push(`--name ${shellArg(config.deviceName)}`);
  if (config.addresses?.length) parts.push(`--addresses ${shellArg(config.addresses.join(','))}`);
  if (config.autoAcceptFolders !== undefined)
    parts.push(`--auto-accept-folders=${config.autoAcceptFolders}`);
  if (config.paused !== undefined) parts.push(`--paused=${config.paused}`);
  if (config.compression) parts.push(`--compression ${shellArg(config.compression)}`);
  if (config.maxSendKbps !== undefined) parts.push(`--max-send-kbps ${config.maxSendKbps}`);
  if (config.maxRecvKbps !== undefined) parts.push(`--max-recv-kbps ${config.maxRecvKbps}`);

  return parts.join(' ');
}
