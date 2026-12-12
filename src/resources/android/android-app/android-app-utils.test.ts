import { describe, expect, it } from 'vitest';

import { addCompileSdkMinor, compileSdkOf } from './android-app-utils.js';

const generated = 'android {\n  namespace = "com.yourname.notes"\n  compileSdk = 37\n  defaultConfig {\n';

describe('android-app', () => {
  it('reads compileSdk from the generated build file', () => {
    expect(compileSdkOf(generated)).toBe(37);
    expect(compileSdkOf('compileSdk = libs.versions.compileSdk.get().toInt()')).toBeNull();
  });

  it('points Gradle at the published android-37.0 platform', () => {
    expect(addCompileSdkMinor(generated)).toBe('android {\n  namespace = "com.yourname.notes"\n  compileSdk = 37\n  compileSdkMinor = 0\n  defaultConfig {\n');
    // Once is enough
    expect(addCompileSdkMinor(addCompileSdkMinor(generated))).toBe(addCompileSdkMinor(generated));
  });
});
