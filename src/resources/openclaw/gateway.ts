import { SpawnStatus, getPty } from '@codifycli/plugin-core';

// OpenClaw runs SQLite maintenance in the background after `gateway install` (and after updates). While it runs, its
// state database holds a schema lock and every command that reads the config fails with StateDatabaseAccessError
// ("retry when it finishes"). The lock is usually gone within a few seconds.
const LOCK_PATTERN = /schema lock|StateDatabaseAccessError/;
const RETRY_DELAY_MS = 3000;
const MAX_WAIT_MS = 120_000;

export function isStateLocked(output: string): boolean {
  return LOCK_PATTERN.test(output);
}

/**
 * Runs an `openclaw gateway ...` command, waiting for OpenClaw's background maintenance to release its state lock.
 * Throws when `throwOnError` is set and the command still fails.
 */
export async function runGatewayCommand(command: string, throwOnError: boolean): Promise<void> {
  const $ = getPty();
  const deadline = Date.now() + MAX_WAIT_MS;

  for (;;) {
    const { data, status } = await $.spawnSafe(command, { interactive: true });
    if (status === SpawnStatus.SUCCESS) {
      return;
    }

    if (isStateLocked(data ?? '') && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
      continue;
    }

    if (throwOnError) {
      throw new Error(`Command "${command}" failed:\n${data ?? ''}`);
    }

    return;
  }
}
