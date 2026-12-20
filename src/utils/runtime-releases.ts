import { RuntimeReleases } from '@codifycli/plugin-core';

/**
 * The newest releases of the runtimes the language resources (python, ruby, go) need for `latest`. A failed lookup
 * throws: the runtime resource then lets the version managers decide, as before.
 */

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) {
    throw new Error(`Unable to load ${url}: ${response.status}`);
  }

  return await response.json() as T;
}

interface EndOfLifeCycle {
  cycle: string;
  latest: string;
}

/** endoflife.date lists release cycles newest first, each with its newest release */
export function newestFromEndOfLife(cycles: EndOfLifeCycle[]): RuntimeReleases {
  const latest = cycles.map((c) => c.latest).find((v) => /^\d+(\.\d+)*$/.test(v));
  return { latest };
}

/** go.dev lists the supported releases newest first, as go1.27.5 */
export function newestGoRelease(releases: Array<{ stable: boolean; version: string }>): RuntimeReleases {
  return { latest: releases.find((r) => r.stable)?.version.replace(/^go/, '') };
}

export async function pythonReleases(): Promise<RuntimeReleases> {
  return newestFromEndOfLife(await fetchJson<EndOfLifeCycle[]>('https://endoflife.date/api/python.json'));
}

export async function rubyReleases(): Promise<RuntimeReleases> {
  return newestFromEndOfLife(await fetchJson<EndOfLifeCycle[]>('https://endoflife.date/api/ruby.json'));
}

export async function goReleases(): Promise<RuntimeReleases> {
  return newestGoRelease(await fetchJson<Array<{ stable: boolean; version: string }>>('https://go.dev/dl/?mode=json'));
}

/** The last non-empty line of a command's output (rc files can print before it) */
export function lastLine(output: string): string | undefined {
  return output.trim().split(/\r?\n/).at(-1)?.trim() || undefined;
}
