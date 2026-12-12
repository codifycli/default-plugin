import { ParameterSetting, Plan, StatefulParameter, StatefulParameterSetting } from '@codifycli/plugin-core';
import { StringIndexedObject } from '@codifycli/schemas';

import { diffItems } from '../../utils/database-items.js';
import { editConfig, editEnv, readConfig, readEnv, updateConfig, updateMcpServer } from './hermes-files.js';

type Settings = Record<string, unknown>;

export interface HermesMcpServer {
  [key: string]: unknown;
  name: string;
}

/** Keys of config.yaml that Codify never reports or writes as `config` */
export const RESERVED_CONFIG_KEYS = ['mcp_servers', '_config_version'];

/**
 * Top level keys of ~/.hermes/config.yaml. A declared key is replaced as a whole, the others are left alone (the
 * framework only compares the keys the config declares).
 */
export class HermesConfigParameter extends StatefulParameter<StringIndexedObject, Settings> {
  getSettings(): ParameterSetting {
    return { type: 'object' };
  }

  override async refresh(): Promise<Settings | null> {
    const config = await readConfig();
    return Object.fromEntries(Object.entries(config).filter(([key]) => !RESERVED_CONFIG_KEYS.includes(key)));
  }

  async add(value: Settings): Promise<void> {
    await editConfig((content) => updateConfig(content, value));
  }

  async modify(newValue: Settings, previousValue: Settings): Promise<void> {
    const removed = Object.keys(previousValue).filter((key) => !(key in newValue));
    await editConfig((content) => updateConfig(content, newValue, removed));
  }

  async remove(value: Settings): Promise<void> {
    await editConfig((content) => updateConfig(content, {}, Object.keys(value)));
  }
}

/** The mcp_servers mapping of ~/.hermes/config.yaml, one entry per server name */
export class HermesMcpServersParameter extends StatefulParameter<StringIndexedObject, HermesMcpServer[]> {
  getSettings(): StatefulParameterSetting {
    return { type: 'array', key: 'name' };
  }

  override async refresh(): Promise<HermesMcpServer[] | null> {
    const servers = (await readConfig()).mcp_servers;
    if (!servers || typeof servers !== 'object' || Array.isArray(servers)) {
      return [];
    }

    return Object.entries(servers as Record<string, Settings>).map(([name, server]) => ({ name, ...server }));
  }

  async add(value: HermesMcpServer[]): Promise<void> {
    await this.apply(value, []);
  }

  async modify(newValue: HermesMcpServer[], previousValue: HermesMcpServer[]): Promise<void> {
    await this.apply(newValue, previousValue);
  }

  async remove(value: HermesMcpServer[]): Promise<void> {
    await this.apply([], value);
  }

  private async apply(desired: HermesMcpServer[], current: HermesMcpServer[]): Promise<void> {
    const { create, remove, update } = diffItems(desired, current, (a, b) => a.name === b.name);
    const write = [...create, ...update.map((u) => u.desired)];

    await editConfig((content) => {
      let result = content;
      for (const { name } of remove) {
        result = updateMcpServer(result, name, undefined);
      }

      for (const { name, ...server } of write) {
        result = updateMcpServer(result, name, server);
      }

      return result;
    });
  }
}

/** Variables in ~/.hermes/.env (API keys and bot tokens) */
export class HermesEnvParameter extends StatefulParameter<StringIndexedObject, Record<string, string>> {
  getSettings(): ParameterSetting {
    return { type: 'object' };
  }

  override async refresh(): Promise<Record<string, string> | null> {
    return readEnv();
  }

  async add(value: Record<string, string>): Promise<void> {
    await editEnv(value);
  }

  async modify(newValue: Record<string, string>, previousValue: Record<string, string>): Promise<void> {
    const removed = Object.fromEntries(
      Object.keys(previousValue).filter((key) => !(key in newValue)).map((key) => [key, undefined]),
    );
    await editEnv({ ...removed, ...newValue });
  }

  async remove(value: Record<string, string>, _plan: Plan<StringIndexedObject>): Promise<void> {
    await editEnv(Object.fromEntries(Object.keys(value).map((key) => [key, undefined])));
  }
}
