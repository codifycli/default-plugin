export interface ConanRemote {
  name: string;
  url: string;
}

/** Parses `conan remote list --format=json`. Anything printed before the JSON (warnings) is skipped. */
export function parseConanRemotes(output: string): ConanRemote[] {
  const start = output.indexOf('[');
  const end = output.lastIndexOf(']');
  if (start === -1 || end < start) {
    return [];
  }

  try {
    const parsed = JSON.parse(output.slice(start, end + 1)) as Array<{ name?: unknown; url?: unknown }>;
    return parsed
      .filter((r) => typeof r.name === 'string' && typeof r.url === 'string')
      .map((r) => ({ name: r.name as string, url: r.url as string }));
  } catch {
    return [];
  }
}

/** Remotes to add (new, or with a new url) and to remove (no longer listed), compared by name. */
export function diffRemotes(desired: ConanRemote[], current: ConanRemote[]): { add: ConanRemote[]; remove: ConanRemote[] } {
  return {
    add: desired.filter((d) => !current.some((c) => c.name === d.name && c.url === d.url)),
    remove: current.filter((c) => !desired.some((d) => d.name === c.name)),
  };
}

/** How conan was installed, from the output of `uv tool list` and `pipx list --short`. */
export function findConanInstaller(uvTools: string, pipxPackages: string): 'pipx' | 'uv' | undefined {
  const hasConan = (output: string) => output.split('\n').some((line) => /^conan\s/.test(line.trim() + ' '));
  if (hasConan(uvTools)) {
    return 'uv';
  }

  if (hasConan(pipxPackages)) {
    return 'pipx';
  }

  return undefined;
}
