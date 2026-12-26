import { ParameterSetting, Plan, StatefulParameter } from '@codifycli/plugin-core';
import { StringIndexedObject } from '@codifycli/schemas';

import {
  JsonObject,
  fileExists,
  findMcpConfigPath,
  readJsonFile,
  readMcpServers,
  settingsPath,
  updateKeys,
  updateMcpServers,
  writeJsonFile,
} from './antigravity-utils.js';

/** Keys of ~/.gemini/antigravity-cli/settings.json. Keys the config doesn't declare stay as they are. */
export class AntigravitySettingsParameter extends StatefulParameter<StringIndexedObject, JsonObject> {
  getSettings(): ParameterSetting {
    return { type: 'object' };
  }

  override async refresh(): Promise<JsonObject | null> {
    const file = settingsPath();
    if (!(await fileExists(file))) return null;
    return readJsonFile(file);
  }

  async add(valueToAdd: JsonObject): Promise<void> {
    const file = settingsPath();
    await writeJsonFile(file, updateKeys(await readJsonFile(file), valueToAdd));
  }

  async modify(newValue: JsonObject, previousValue: JsonObject): Promise<void> {
    const file = settingsPath();
    const removed = Object.keys(previousValue).filter((key) => !(key in newValue));
    await writeJsonFile(file, updateKeys(await readJsonFile(file), newValue, removed));
  }

  async remove(valueToRemove: JsonObject, _plan: Plan<StringIndexedObject>): Promise<void> {
    const file = settingsPath();
    if (!(await fileExists(file))) return;
    await writeJsonFile(file, updateKeys(await readJsonFile(file), {}, Object.keys(valueToRemove)));
  }
}

/** Servers in the mcpServers map of mcp_config.json. Servers the config doesn't declare stay. */
export class AntigravityMcpServersParameter extends StatefulParameter<StringIndexedObject, JsonObject> {
  getSettings(): ParameterSetting {
    return { type: 'object' };
  }

  override async refresh(): Promise<JsonObject | null> {
    const file = await findMcpConfigPath(fileExists);
    if (!(await fileExists(file))) return null;
    return readMcpServers(await readJsonFile(file));
  }

  async add(valueToAdd: JsonObject): Promise<void> {
    const file = await findMcpConfigPath(fileExists);
    await writeJsonFile(file, updateMcpServers(await readJsonFile(file), valueToAdd));
  }

  async modify(newValue: JsonObject, previousValue: JsonObject): Promise<void> {
    const file = await findMcpConfigPath(fileExists);
    const removed = Object.keys(previousValue).filter((name) => !(name in newValue));
    await writeJsonFile(file, updateMcpServers(await readJsonFile(file), newValue, removed));
  }

  async remove(valueToRemove: JsonObject, _plan: Plan<StringIndexedObject>): Promise<void> {
    const file = await findMcpConfigPath(fileExists);
    if (!(await fileExists(file))) return;
    await writeJsonFile(file, updateMcpServers(await readJsonFile(file), {}, Object.keys(valueToRemove)));
  }
}
