import { ArrayStatefulParameter, ParameterSetting, StatefulParameter, Utils } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
  changeZedSettings,
  customMcpServers,
  EXTENSIONS_KEY,
  listedExtensions,
  MCP_SERVERS_KEY,
  readZedSettings,
  Settings,
  ZedMcpServer,
} from './zed-settings.js';
import type { ZedConfig } from './zed.js';

/** Zed has no command that installs an extension: it installs the ones listed in settings.json when it starts. */
export class ZedExtensionsParameter extends ArrayStatefulParameter<ZedConfig, string> {
  async refresh(): Promise<string[] | null> {
    return listedExtensions(await readZedSettings());
  }

  async addItem(id: string): Promise<void> {
    await changeZedSettings([[[EXTENSIONS_KEY, id], true]]);
  }

  async removeItem(id: string): Promise<void> {
    await changeZedSettings([[[EXTENSIONS_KEY, id], undefined]]);
    await fs.rm(path.join(zedDataDirectory(), 'extensions', 'installed', id), { recursive: true, force: true });
  }
}

/** The keys of settings.json, without the ones the other parameters manage. */
export class ZedSettingsParameter extends StatefulParameter<ZedConfig, Settings> {
  getSettings(): ParameterSetting {
    return { type: 'object' };
  }

  override async refresh(): Promise<Settings | null> {
    const { [EXTENSIONS_KEY]: _extensions, [MCP_SERVERS_KEY]: _servers, ...settings } = await readZedSettings();
    return Object.keys(settings).length > 0 ? settings : null;
  }

  async add(settings: Settings): Promise<void> {
    await changeZedSettings(Object.entries(settings));
  }

  async modify(newValue: Settings, previousValue: Settings): Promise<void> {
    const removed = Object.keys(previousValue).filter((key) => !(key in newValue));
    await changeZedSettings([
      ...removed.map((key): [string, undefined] => [key, undefined]),
      ...Object.entries(newValue),
    ]);
  }

  async remove(settings: Settings): Promise<void> {
    await changeZedSettings(Object.keys(settings).map((key) => [key, undefined]));
  }
}

export class ZedMcpServersParameter extends StatefulParameter<ZedConfig, Record<string, ZedMcpServer>> {
  getSettings(): ParameterSetting {
    return { type: 'object' };
  }

  override async refresh(): Promise<Record<string, ZedMcpServer> | null> {
    const servers = customMcpServers(await readZedSettings());
    return Object.keys(servers).length > 0 ? servers : null;
  }

  async add(servers: Record<string, ZedMcpServer>): Promise<void> {
    await changeZedSettings(Object.entries(servers).map(([name, server]) => [[MCP_SERVERS_KEY, name], server]));
  }

  async modify(newValue: Record<string, ZedMcpServer>, previousValue: Record<string, ZedMcpServer>): Promise<void> {
    await this.remove(Object.fromEntries(Object.entries(previousValue).filter(([name]) => !(name in newValue))));
    await this.add(newValue);
  }

  async remove(servers: Record<string, ZedMcpServer>): Promise<void> {
    await changeZedSettings(Object.keys(servers).map((name) => [[MCP_SERVERS_KEY, name], undefined]));
  }
}

/** Where Zed keeps its conversations, installed extensions and language servers */
export function zedDataDirectory(): string {
  return Utils.isMacOS()
    ? path.join(os.homedir(), 'Library', 'Application Support', 'Zed')
    : path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share'), 'zed');
}
