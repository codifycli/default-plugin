import { ArrayStatefulParameter, Plan, SpawnStatus, Utils, getPty } from '@codifycli/plugin-core';

import { scoopExport } from './scoop-export.js';
import { ScoopConfig } from './scoop.js';
import {
  ScoopBucket,
  appInstallCommand,
  bucketAddCommand,
  bucketRemoveCommand,
  bucketsLikeDesired,
  isSameBucket,
  isSameBucketUrl,
} from './scoop-utils.js';

/** Same name, and the same url when both sides give one */
export function isSameBucketEntry(a: ScoopBucket, b: ScoopBucket): boolean {
  if (!isSameBucket(a, b)) {
    return false;
  }

  return typeof a === 'string' || typeof b === 'string' || isSameBucketUrl(a.url, b.url);
}

export class ScoopBucketsParameter extends ArrayStatefulParameter<ScoopConfig, ScoopBucket> {
  override getSettings() {
    return {
      type: 'array' as const,
      isElementEqual: isSameBucketEntry,
    };
  }

  async refresh(desired: ScoopBucket[] | null): Promise<ScoopBucket[] | null> {
    const { buckets } = await scoopExport();
    const installed = bucketsLikeDesired(buckets, desired);
    return installed.length > 0 ? installed : null;
  }

  async addItem(bucket: ScoopBucket, _plan: Plan<ScoopConfig>): Promise<void> {
    const $ = getPty();

    // Scoop clones buckets with git
    const git = await $.spawnSafe('Get-Command git -ErrorAction Stop | Out-Null', { interactive: true });
    if (git.status === SpawnStatus.ERROR) {
      Utils.log('Installing git with Scoop (scoop install git): Scoop needs it to add buckets.');
      await $.spawn(appInstallCommand('git'), { interactive: true });
    }

    // A bucket with the same name and another url is replaced
    if (typeof bucket !== 'string') {
      await $.spawnSafe(bucketRemoveCommand(bucket), { interactive: true });
    }

    await $.spawn(bucketAddCommand(bucket), { interactive: true });
  }

  async removeItem(bucket: ScoopBucket, _plan: Plan<ScoopConfig>): Promise<void> {
    await getPty().spawn(bucketRemoveCommand(bucket), { interactive: true });
  }
}
