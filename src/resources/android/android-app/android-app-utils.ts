/** The compileSdk of a generated app/build.gradle.kts: `compileSdk = 37` -> 37 */
export function compileSdkOf(buildGradle: string): null | number {
  const match = buildGradle.match(/^\s*compileSdk\s*=\s*(\d+)\s*$/m);
  return match ? Number(match[1]) : null;
}

/**
 * Newer SDK platforms are only published with a minor version (android-37.0, android-37.1...), and Gradle looks for
 * `compileSdk = 37` as android-37. Adding `compileSdkMinor = 0` makes it look for android-37.0, which exists.
 */
export function addCompileSdkMinor(buildGradle: string, minor = 0): string {
  if (/^\s*compileSdkMinor\s*=/m.test(buildGradle)) {
    return buildGradle;
  }

  return buildGradle.replace(/^(\s*)(compileSdk\s*=\s*\d+)\s*$/m, `$1$2\n$1compileSdkMinor = ${minor}`);
}
