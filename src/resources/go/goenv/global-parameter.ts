import { getPty, SpawnStatus } from '@codifycli/plugin-core';

import { GlobalVersionParameter } from '../../../utils/global-version-parameter.js';
import { goenvCommands } from './goenv-cli.js';
import { GoVersionsParameter } from './go-versions-parameter.js';
import { GoenvConfig } from './goenv.js';

export class GoenvGlobalParameter extends GlobalVersionParameter<GoenvConfig> {
  constructor() {
    super(new GoVersionsParameter());
  }

  protected async readGlobal(): Promise<null | string> {
    const $ = getPty();
    const { readGlobal } = await goenvCommands();
    const { data, status } = await $.spawnSafe(readGlobal, { interactive: true });
    if (status === SpawnStatus.ERROR) {
      return null;
    }

    return parseGlobalVersion(data);
  }

  protected async setGlobal(version: string): Promise<void> {
    const $ = getPty();
    const { setGlobal } = await goenvCommands();
    await $.spawn(setGlobal(version), { interactive: true });
  }

  override async remove(): Promise<void> {
    const $ = getPty();
    const { setGlobal } = await goenvCommands();
    await $.spawn(setGlobal('system'), { interactive: true });
  }
}

/** Returns null when goenv reports "system" (no user-managed version set). */
function parseGlobalVersion(output: string): null | string {
  // goenv global prints one version per line when several are set; the first one is the default
  const version = output.split('\n').map((line) => line.trim()).find(Boolean) ?? '';
  return version === '' || version === 'system' ? null : version;
}
