import { ArrayStatefulParameter, Utils } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { addConnection, DataSourcesJson, dataSourcesFile, DbeaverConnection, isConnectionEqual, parseDataSources, readConnections, removeConnection } from './dbeaver-utils.js';
import type { DbeaverConfig } from './dbeaver.js';

export function connectionsFile(): string {
  return dataSourcesFile(process.platform, os.homedir(), process.env.XDG_DATA_HOME);
}

async function readFile(): Promise<DataSourcesJson> {
  return parseDataSources(await fs.readFile(connectionsFile(), 'utf8').catch(() => undefined));
}

async function writeFile(json: DataSourcesJson): Promise<void> {
  const file = connectionsFile();
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(json, null, '\t'), 'utf8');
}

/** Connections in DBeaver's data-sources.json, matched by name. Connections you made in DBeaver stay. */
export class ConnectionsParameter extends ArrayStatefulParameter<DbeaverConfig, DbeaverConnection> {
  override getSettings() {
    return {
      type: 'array' as const,
      isElementEqual: (a: DbeaverConnection, b: DbeaverConnection) => isConnectionEqual(a, b),
      filterInStatelessMode: (desired: DbeaverConnection[], current: DbeaverConnection[]) =>
        current.filter((c) => desired.some((d) => d.name === c.name)),
    };
  }

  async refresh(): Promise<DbeaverConnection[] | null> {
    return readConnections(await readFile());
  }

  async addItem(item: DbeaverConnection): Promise<void> {
    Utils.log(`Adding the connection ${item.name} to DBeaver in ${connectionsFile()}. Quit DBeaver first if it's open, or it may write over it.`);
    await writeFile(addConnection(await readFile(), item));
  }

  async removeItem(item: DbeaverConnection): Promise<void> {
    Utils.log(`Removing the connection ${item.name} from DBeaver in ${connectionsFile()}.`);
    await writeFile(removeConnection(await readFile(), item));
  }
}
