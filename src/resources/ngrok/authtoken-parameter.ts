import { ParameterSetting, Plan, StatefulParameter, getPty } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';

import type { NgrokConfig } from './ngrok.js';
import { configPaths, parseAuthtoken, removeAuthtoken } from './ngrok-utils.js';

async function readFile(file: string): Promise<null | string> {
  try {
    return await fs.readFile(file, 'utf8');
  } catch {
    return null;
  }
}

/** The authtoken in ngrok's config file (ngrok.yml), which connects the agent to your ngrok account */
export class AuthtokenParameter extends StatefulParameter<NgrokConfig, string> {
  getSettings(): ParameterSetting {
    return { type: 'string', isSensitive: true };
  }

  override async refresh(): Promise<null | string> {
    for (const file of configPaths()) {
      const contents = await readFile(file);
      const token = contents === null ? null : parseAuthtoken(contents);
      if (token) {
        return token;
      }
    }

    return null;
  }

  async add(token: string, _plan: Plan<NgrokConfig>): Promise<void> {
    await this.save(token);
  }

  async modify(token: string, _previous: string, _plan: Plan<NgrokConfig>): Promise<void> {
    await this.save(token);
  }

  async remove(_token: string, _plan: Plan<NgrokConfig>): Promise<void> {
    for (const file of configPaths()) {
      const contents = await readFile(file);
      if (contents !== null && parseAuthtoken(contents)) {
        await fs.writeFile(file, removeAuthtoken(contents));
      }
    }
  }

  private async save(token: string): Promise<void> {
    // Passed in the environment so the token isn't shown in the command Codify prints
    await getPty().spawn('ngrok config add-authtoken "$CODIFY_NGROK_AUTHTOKEN"', {
      interactive: true,
      env: { CODIFY_NGROK_AUTHTOKEN: token },
    });
  }
}
