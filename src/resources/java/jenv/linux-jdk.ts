import { PackageManager, SpawnStatus, Utils, getPty } from '@codifycli/plugin-core';

/** The major version in the output of `pacman -Si`'s "Version" line (`25.0.1.u8-1` → 25, `8.462.u08-1` → 8). */
export function parsePacmanMajor(pacmanSiOutput: string): number | undefined {
  const version = pacmanSiOutput.match(/^Version\s*:\s*(?:\d+:)?(\d+)/m)?.[1];
  return version === undefined ? undefined : Number.parseInt(version, 10);
}

/**
 * The Arch package of an OpenJDK major version: older releases are jdk17-openjdk, jdk21-openjdk..., the newest one is
 * jdk-openjdk. Undefined when the repositories don't have that version.
 */
async function archJdkPackage(version: number): Promise<string | undefined> {
  const $ = getPty();
  const versioned = `jdk${version}-openjdk`;
  if ((await $.spawnSafe(`pacman -Si ${versioned}`)).status === SpawnStatus.SUCCESS) {
    return versioned;
  }

  const latest = await $.spawnSafe('pacman -Si jdk-openjdk');
  if (latest.status === SpawnStatus.SUCCESS && parsePacmanMajor(latest.data) === version) {
    return 'jdk-openjdk';
  }

  return undefined;
}

/** Installs the OpenJDK of a major version with the system package manager (apt, dnf, yum or pacman). */
export async function installLinuxJdk(version: number): Promise<void> {
  let pacmanPackage: string | undefined;
  if (Utils.isArchBased()) {
    pacmanPackage = await archJdkPackage(version);
    if (!pacmanPackage) {
      throw new Error(`OpenJDK ${version} isn't in the Arch repositories. They have the newest release as jdk-openjdk and older ones as jdk<version>-openjdk (pacman -Ss openjdk lists them).`);
    }
  }

  Utils.log(`Installing OpenJDK ${version} with the system package manager.`);
  await Utils.installViaPkgMgr(`openjdk-${version}-jdk`, {
    [PackageManager.DNF]: { packageName: `java-${version}-openjdk-devel` },
    [PackageManager.PACMAN]: { packageName: pacmanPackage },
    [PackageManager.YUM]: { packageName: `java-${version}-openjdk-devel` },
  });
}

/** Uninstalls the OpenJDK installed in a JVM directory (/usr/lib/jvm/java-17-openjdk...). */
export async function uninstallLinuxJdk(version: number, jvmPath: string): Promise<void> {
  if (Utils.isArchBased()) {
    // The package that owns the directory: jdk17-openjdk, or jdk-openjdk for the newest release
    const $ = getPty();
    const { data, status } = await $.spawnSafe(`pacman -Qqo ${jvmPath}/bin/java`);
    if (status === SpawnStatus.SUCCESS && data.trim()) {
      await Utils.uninstallViaPkgMgr(data.trim(), undefined, PackageManager.PACMAN);
    }

    return;
  }

  await Utils.uninstallViaPkgMgr(`openjdk-${version}-jdk`, {
    [PackageManager.DNF]: { packageName: `java-${version}-openjdk-devel` },
    [PackageManager.YUM]: { packageName: `java-${version}-openjdk-devel` },
  });
}
