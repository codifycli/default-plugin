import { SpawnStatus, Utils, getPty } from '@codifycli/plugin-core';
import path from 'node:path';

import { FileUtils } from '../../utils/file-utils.js';
import { shellArg } from '../../utils/shell-escape.js';
import { brewSdkDir, linuxSdkDir } from './gcloud-utils.js';

/** Turns off gcloud's questions, so no command waits for an answer that never comes */
export const NO_PROMPTS_ENV = { CLOUDSDK_CORE_DISABLE_PROMPTS: '1' };

export async function brewPrefix(): Promise<string> {
  const $ = getPty();
  const { data, status } = await $.spawnSafe('brew --prefix', { interactive: true });
  if (status === SpawnStatus.SUCCESS && data.trim().startsWith('/')) {
    return data.trim().split('\n').pop()!.trim();
  }

  return (await Utils.isArmArch()) ? '/opt/homebrew' : '/usr/local';
}

/** The SDK folder Codify installs to on this OS (the cask's on macOS, ~/google-cloud-sdk on Linux) */
export async function sdkDir(): Promise<string> {
  return Utils.isMacOS() ? brewSdkDir(await brewPrefix()) : linuxSdkDir();
}

/**
 * The gcloud command to run. Right after an install gcloud isn't on the PATH of this process yet, so the SDK's own
 * binary is used when it exists.
 */
export async function gcloudCommand(): Promise<string> {
  const binary = path.join(await sdkDir(), 'bin', 'gcloud');
  return (await FileUtils.fileExists(binary)) ? shellArg(binary) : 'gcloud';
}
