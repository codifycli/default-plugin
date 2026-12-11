import { ArrayStatefulParameter, Plan, SpawnStatus, getPty } from '@codifycli/plugin-core';

import { shellArg } from '../../utils/shell-escape.js';
import { NO_PROMPTS_ENV, gcloudCommand } from './gcloud-cli.js';
import type { GcloudConfig } from './gcloud.js';
import { isComponentManagerDisabled, parseComponentIds } from './gcloud-utils.js';

export class ComponentsParameter extends ArrayStatefulParameter<GcloudConfig, string> {
  async refresh(_desired: string[] | null): Promise<string[] | null> {
    const $ = getPty();
    const gcloud = await gcloudCommand();
    const { data, status } = await $.spawnSafe(
      `${gcloud} components list --only-local-state --format="value(id)" --quiet`,
      { interactive: true, env: NO_PROMPTS_ENV },
    );

    // An install from apt, dnf or snap has no component manager: report nothing installed, addItem explains why
    if (status !== SpawnStatus.SUCCESS || isComponentManagerDisabled(data)) {
      return [];
    }

    return parseComponentIds(data);
  }

  async addItem(item: string, _plan: Plan<GcloudConfig>): Promise<void> {
    await this.run(`components install ${shellArg(item)}`);
  }

  async removeItem(item: string, _plan: Plan<GcloudConfig>): Promise<void> {
    await this.run(`components remove ${shellArg(item)}`);
  }

  private async run(args: string): Promise<void> {
    const $ = getPty();
    const gcloud = await gcloudCommand();
    const result = await $.spawnSafe(`${gcloud} ${args} --quiet`, { interactive: true, env: NO_PROMPTS_ENV });

    if (isComponentManagerDisabled(result.data)) {
      throw new Error('This gcloud was installed with apt, dnf or snap, which turns off gcloud components. '
        + 'Install the component with your package manager instead (for example google-cloud-cli-gke-gcloud-auth-plugin or kubectl), '
        + 'or uninstall that gcloud and apply again so Codify installs Google\'s archive, which supports components.');
    }

    if (result.status !== SpawnStatus.SUCCESS) {
      throw new Error(`gcloud ${args} failed:\n${result.data}`);
    }
  }
}
