import { ParameterSetting, StatefulParameter, getPty } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';

import type { PulumiConfig } from './pulumi.js';
import { credentialsPath, isSameBackend, loginCommand, needsUserInput, parseCurrentBackend } from './pulumi-utils.js';

/**
 * The backend Pulumi keeps its state (stacks and their resources) in, as pulumi login saves it in
 * ~/.pulumi/credentials.json. Changing it logs in to the new one; the stacks in the old one stay where they are.
 */
export class PulumiBackendParameter extends StatefulParameter<PulumiConfig, string> {
  getSettings(): ParameterSetting {
    return {
      type: 'string',
      isEqual: (desired, current) => isSameBackend(String(desired), String(current)),
    };
  }

  override async refresh(): Promise<null | string> {
    const credentials = await fs.readFile(credentialsPath(), 'utf8').catch(() => null);
    return credentials ? parseCurrentBackend(credentials) : null;
  }

  async add(valueToAdd: string): Promise<void> {
    await login(valueToAdd);
  }

  async modify(newValue: string): Promise<void> {
    await login(newValue);
  }

  async remove(): Promise<void> {
    // Logs out of the current backend only. Its stacks, and any saved access tokens for other backends, stay.
    await getPty().spawnSafe('pulumi logout', { interactive: true });
  }
}

async function login(backend: string): Promise<void> {
  await getPty().spawn(loginCommand(backend), {
    interactive: true,
    // pulumi login to Pulumi Cloud asks for an access token or to press Enter to log in in the browser
    stdin: needsUserInput(backend) && !process.env.PULUMI_ACCESS_TOKEN,
  });
}
