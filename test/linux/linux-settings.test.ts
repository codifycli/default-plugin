import { afterAll, describe, expect, it } from 'vitest';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { Utils } from '@codifycli/plugin-core';

// gsettings only saves inside a desktop session, so this needs a GNOME desktop (not a headless runner)
const hasGnomeSession = /gnome|ubuntu/i.test(process.env.XDG_CURRENT_DESKTOP ?? '');

describe('linux-settings resource integration tests', { skip: !Utils.isLinux() || !hasGnomeSession }, async () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Can switch between dark and light appearance', { timeout: 300000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      { type: 'linux-settings', appearance: 'dark' },
    ], {
      skipUninstall: true,
      validateApply: async () => {
        const { data } = await testSpawn('gsettings get org.gnome.desktop.interface color-scheme');
        expect(data.trim()).toBe('\'prefer-dark\'');
      },
      testModify: {
        modifiedConfigs: [{ type: 'linux-settings', appearance: 'light' }],
        validateModify: async () => {
          const { data } = await testSpawn('gsettings get org.gnome.desktop.interface color-scheme');
          expect(data.trim()).toBe('\'default\'');

          const { data: theme } = await testSpawn('gsettings get org.gnome.desktop.interface gtk-theme');
          expect(theme.trim()).not.toMatch(/-dark'$/i);
        },
      },
    });
  });

  it('Can configure the keyboard, touchpad and mouse', { timeout: 300000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      {
        type: 'linux-settings',
        keyboard: { repeatDelay: 250, repeatInterval: 20 },
        touchpad: { tapToClick: true },
        mouse: { acceleration: false },
      },
    ], {
      skipUninstall: true,
      validateApply: async () => {
        const { data: delay } = await testSpawn('gsettings get org.gnome.desktop.peripherals.keyboard delay');
        expect(delay.trim()).toBe('uint32 250');

        const { data: interval } = await testSpawn('gsettings get org.gnome.desktop.peripherals.keyboard repeat-interval');
        expect(interval.trim()).toBe('uint32 20');

        const { data: tap } = await testSpawn('gsettings get org.gnome.desktop.peripherals.touchpad tap-to-click');
        expect(tap.trim()).toBe('true');

        const { data: accel } = await testSpawn('gsettings get org.gnome.desktop.peripherals.mouse accel-profile');
        expect(accel.trim()).toBe('\'flat\'');
      },
      testModify: {
        modifiedConfigs: [{
          type: 'linux-settings',
          keyboard: { repeatDelay: 400, repeatInterval: 30 },
          touchpad: { tapToClick: false },
          mouse: { acceleration: true },
        }],
        validateModify: async () => {
          const { data: delay } = await testSpawn('gsettings get org.gnome.desktop.peripherals.keyboard delay');
          expect(delay.trim()).toBe('uint32 400');

          const { data: tap } = await testSpawn('gsettings get org.gnome.desktop.peripherals.touchpad tap-to-click');
          expect(tap.trim()).toBe('false');

          const { data: accel } = await testSpawn('gsettings get org.gnome.desktop.peripherals.mouse accel-profile');
          expect(accel.trim()).toBe('\'adaptive\'');
        },
      },
    });
  });

  it('Can configure the top bar clock', { timeout: 300000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      { type: 'linux-settings', interface: { clockFormat: '24h', showSeconds: true } },
    ], {
      skipUninstall: true,
      validateApply: async () => {
        const { data: format } = await testSpawn('gsettings get org.gnome.desktop.interface clock-format');
        expect(format.trim()).toBe('\'24h\'');

        const { data: seconds } = await testSpawn('gsettings get org.gnome.desktop.interface clock-show-seconds');
        expect(seconds.trim()).toBe('true');
      },
      testModify: {
        modifiedConfigs: [{ type: 'linux-settings', interface: { clockFormat: '12h', showSeconds: false } }],
        validateModify: async () => {
          const { data: format } = await testSpawn('gsettings get org.gnome.desktop.interface clock-format');
          expect(format.trim()).toBe('\'12h\'');
        },
      },
    });
  });

  afterAll(async () => {
    await testSpawn('gsettings reset org.gnome.desktop.interface color-scheme');
    await testSpawn('gsettings reset org.gnome.desktop.interface clock-format');
    await testSpawn('gsettings reset org.gnome.desktop.interface clock-show-seconds');
    await testSpawn('gsettings reset org.gnome.desktop.peripherals.keyboard delay');
    await testSpawn('gsettings reset org.gnome.desktop.peripherals.keyboard repeat-interval');
    await testSpawn('gsettings reset org.gnome.desktop.peripherals.touchpad tap-to-click');
    await testSpawn('gsettings reset org.gnome.desktop.peripherals.mouse accel-profile');
  });
});
