/** The triplet vcpkg builds for when a package doesn't name one (fmt -> fmt:x64-linux). */
export function defaultTriplet(platform: string, arch: string, env: Record<string, string | undefined> = {}): string {
  if (env.VCPKG_DEFAULT_TRIPLET) {
    return env.VCPKG_DEFAULT_TRIPLET;
  }

  const cpu = arch === 'arm64' ? 'arm64' : 'x64';
  return `${cpu}-${platform === 'darwin' ? 'osx' : 'linux'}`;
}

/**
 * Parses `vcpkg list`. Each installed package is one line ("fmt:x64-linux   11.0.2#1   description"), and each
 * feature another ("curl[ssl]:x64-linux ..."), which is skipped. Packages built for the default triplet are returned
 * without it, the way people write them in a config.
 */
export function parseVcpkgList(output: string, triplet: string): string[] {
  return output
    .split('\n')
    .map((line) => line.trim().split(/\s+/)[0])
    .filter((spec) => spec && spec.includes(':') && !spec.includes('['))
    .map((spec) => (spec.endsWith(`:${triplet}`) ? spec.slice(0, -(triplet.length + 1)) : spec));
}

/** "curl[ssl,http2]:x64-linux" -> { name: "curl", triplet: "x64-linux" } */
export function parsePackageSpec(spec: string): { name: string; triplet?: string } {
  const [nameAndFeatures, triplet] = spec.split(':');
  return { name: nameAndFeatures.split('[')[0], triplet };
}

/** The same port for the same triplet, ignoring features (vcpkg list shows features on their own lines). */
export function isSamePackage(desired: string, current: string, triplet: string): boolean {
  const a = parsePackageSpec(desired);
  const b = parsePackageSpec(current);
  return a.name === b.name && (a.triplet ?? triplet) === (b.triplet ?? triplet);
}

/** The lines Codify adds to the shell startup file so vcpkg is on PATH and finds its root. */
export function vcpkgShellRcLines(root: string): string[] {
  return [`export VCPKG_ROOT="${root}"`, 'export PATH="$VCPKG_ROOT:$PATH"'];
}
