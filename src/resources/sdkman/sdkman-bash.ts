import { PackageManager, SpawnStatus, Utils, getPty } from '@codifycli/plugin-core';

import { shellArg } from '../../utils/shell-escape.js';
import { isSupportedBash } from './sdkman-utils.js';

const HOMEBREW_BASH = ['/opt/homebrew/bin/bash', '/usr/local/bin/bash'];

async function supports(bash: string): Promise<boolean> {
  const { data, status } = await getPty().spawnSafe(`${bash === 'bash' ? 'bash' : shellArg(bash)} --version`);
  return status === SpawnStatus.SUCCESS && isSupportedBash(data);
}

/**
 * A bash that can run SDKMAN (Bash 4 or newer). Linux has one. macOS ships Bash 3.2, which SDKMAN's installer refuses,
 * so Homebrew's bash is used there, and installed first when `install` is set. /bin/bash and your login shell stay.
 */
export async function sdkmanBash(install: boolean): Promise<string> {
  if (await supports('bash')) {
    return 'bash';
  }

  if (Utils.isMacOS()) {
    for (const candidate of HOMEBREW_BASH) {
      if (await supports(candidate)) {
        return candidate;
      }
    }

    if (install) {
      Utils.log('Installing bash from Homebrew: SDKMAN needs Bash 4 or newer, and macOS comes with Bash 3.2. Your login shell isn\'t changed.');
      await Utils.installViaPkgMgr('bash', undefined, PackageManager.BREW);
      for (const candidate of HOMEBREW_BASH) {
        if (await supports(candidate)) {
          return candidate;
        }
      }
    }
  }

  throw new Error('SDKMAN needs Bash 4 or newer, and no such bash was found. On macOS, install it with brew install bash.');
}
