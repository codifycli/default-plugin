import { getPty, SpawnStatus, Utils } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';

/**
 * A background service: a Homebrew formula started with `brew services` on macOS, a systemd unit on Linux. Used by the
 * database servers (postgres, mysql, mariadb, redis, valkey).
 */
export interface ServiceRef {
  brew?: string;
  systemd?: string;
}

export interface BrewServiceInfo {
  /** Started at login: brew services wrote a LaunchAgent for it (`brew services start`) */
  registered: boolean;
  running: boolean;
}

/** Parses `brew services info <formula> --json` (Homebrew pretty prints it over many lines) */
export function parseBrewServiceInfo(output: string): BrewServiceInfo | null {
  const json = lastJson(output);
  const info = Array.isArray(json) ? json[0] : json;
  if (!info || typeof info !== 'object') {
    return null;
  }

  return {
    registered: Boolean((info as Record<string, unknown>).registered),
    running: Boolean((info as Record<string, unknown>).running),
  };
}

/** The last line of a command's output that parses as JSON (rc files or warnings can print before it) */
export function lastJsonLine(output: string): unknown {
  const lines = output.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).reverse();
  for (const line of lines) {
    if (!line.startsWith('[') && !line.startsWith('{')) {
      continue;
    }

    try {
      return JSON.parse(line);
    } catch {
      // Not this line
    }
  }

  return undefined;
}

/**
 * The last JSON value in a command's output, on one line or pretty printed over several (`brew services info --json`).
 * Lines before it (rc files, warnings) are skipped.
 */
export function lastJson(output: string): unknown {
  // The widest block that parses, ending at the last closing line: a line inside pretty printed JSON ("{}", "[1]")
  // can parse on its own
  const lines = output.split(/\r?\n/).map((l) => l.trim());
  const starts = lines.flatMap((l, i) => (l.startsWith('[') || l.startsWith('{') ? [i] : []));
  const ends = lines.flatMap((l, i) => (l.endsWith(']') || l.endsWith('}') ? [i] : []));

  for (const end of ends.reverse()) {
    for (const start of starts.filter((s) => s <= end)) {
      try {
        return JSON.parse(lines.slice(start, end + 1).join('\n'));
      } catch {
        // Not this block
      }
    }
  }

  return undefined;
}

/** systemd runs as PID 1 when /run/systemd/system exists (the check systemd's own sd_booted() does). */
export async function hasSystemd(): Promise<boolean> {
  try {
    await fs.access('/run/systemd/system');
    return true;
  } catch {
    return false;
  }
}

async function brewInfo(formula: string): Promise<BrewServiceInfo | null> {
  const { status, data } = await getPty().spawnSafe(`brew services info ${formula} --json`, {
    interactive: true,
    env: { HOMEBREW_NO_AUTO_UPDATE: 1 },
  });
  return status === SpawnStatus.SUCCESS ? parseBrewServiceInfo(data) : null;
}

async function assertSystemd(unit: string): Promise<void> {
  if (!(await hasSystemd())) {
    throw new Error(`systemd isn't running on this machine, so Codify can't start ${unit}. Start the server yourself (or turn on systemd, ex: in WSL) and apply again.`);
  }
}

/** Whether the service starts on its own: at login with brew services, at boot with systemd */
export async function isAutoStartEnabled(ref: ServiceRef): Promise<boolean> {
  if (Utils.isMacOS() && ref.brew) {
    return (await brewInfo(ref.brew))?.registered ?? false;
  }

  if (ref.systemd) {
    const { status } = await getPty().spawnSafe(`systemctl is-enabled ${ref.systemd}`);
    return status === SpawnStatus.SUCCESS;
  }

  return false;
}

export async function isServiceRunning(ref: ServiceRef): Promise<boolean> {
  if (Utils.isMacOS() && ref.brew) {
    return (await brewInfo(ref.brew))?.running ?? false;
  }

  if (ref.systemd) {
    const { status } = await getPty().spawnSafe(`systemctl is-active ${ref.systemd}`);
    return status === SpawnStatus.SUCCESS;
  }

  return false;
}

/**
 * true: starts the service now and every time the computer starts (`brew services start`, `systemctl enable --now`).
 * false: stops it and stops it from starting on its own.
 */
export async function setAutoStart(ref: ServiceRef, enabled: boolean): Promise<void> {
  const $ = getPty();

  if (Utils.isMacOS() && ref.brew) {
    await (enabled
      ? $.spawn(`brew services start ${ref.brew}`, { interactive: true })
      : $.spawnSafe(`brew services stop ${ref.brew}`, { interactive: true }));
    return;
  }

  if (ref.systemd) {
    if (enabled) {
      await assertSystemd(ref.systemd);
      await $.spawn(`systemctl enable --now ${ref.systemd}`, { requiresRoot: true });
    } else {
      await $.spawnSafe(`systemctl disable --now ${ref.systemd}`, { requiresRoot: true });
    }
  }
}

/** Starts the service if it isn't running, without making it start on its own (`brew services run`) */
export async function ensureServiceRunning(ref: ServiceRef): Promise<void> {
  if (await isServiceRunning(ref)) {
    return;
  }

  const $ = getPty();
  if (Utils.isMacOS() && ref.brew) {
    await $.spawn(`brew services run ${ref.brew}`, { interactive: true });
    return;
  }

  if (ref.systemd) {
    await assertSystemd(ref.systemd);
    await $.spawn(`systemctl start ${ref.systemd}`, { requiresRoot: true });
  }
}

/** Restarts the service so it reads its configuration again. Keeps whether it starts on its own. */
export async function restartService(ref: ServiceRef): Promise<void> {
  const $ = getPty();

  if (Utils.isMacOS() && ref.brew) {
    const info = await brewInfo(ref.brew);
    if (info?.registered) {
      await $.spawn(`brew services restart ${ref.brew}`, { interactive: true });
    } else {
      await $.spawnSafe(`brew services stop ${ref.brew}`, { interactive: true });
      await $.spawn(`brew services run ${ref.brew}`, { interactive: true });
    }

    return;
  }

  if (ref.systemd) {
    await assertSystemd(ref.systemd);
    await $.spawn(`systemctl restart ${ref.systemd}`, { requiresRoot: true });
  }
}

/** Waits until `check` succeeds, for a server that was just started */
export async function waitFor(check: () => Promise<boolean>, what: string, seconds = 30): Promise<void> {
  for (let attempt = 0; attempt < seconds; attempt++) {
    // eslint-disable-next-line no-await-in-loop
    if (await check()) {
      return;
    }

    // eslint-disable-next-line no-await-in-loop
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  throw new Error(`${what} did not start within ${seconds} seconds.`);
}
