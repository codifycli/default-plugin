import { describe, expect, it } from 'vitest';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { Utils } from '@codifycli/plugin-core';
import fs from 'node:fs';
import os from 'node:os';
import * as path from 'node:path';

const launchAgent = path.join(os.homedir(), 'Library', 'LaunchAgents', 'com.codifycli.modifier-keys.plist');

// gsettings only saves inside a desktop session, so Linux needs a GNOME desktop (not a headless runner)
const hasGnomeSession = /gnome|ubuntu/i.test(process.env.XDG_CURRENT_DESKTOP ?? '');

describe('modifier-keys resource integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Can swap Command and Control and remap Caps Lock on macOS', { skip: !Utils.isMacOS(), timeout: 300000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      { type: 'modifier-keys', capsLock: 'escape', swap: ['command-control'] },
    ], {
      validateApply: async () => {
        const { data } = await testSpawn('hidutil property --get UserKeyMapping');
        // 0x700000039 (Caps Lock) -> 0x700000029 (Escape), 0x7000000E3 (left Command) <-> 0x7000000E0 (left Control)
        expect(data).toContain(String(0x7_0000_0039));
        expect(data).toContain(String(0x7_0000_0029));
        expect(data).toContain(String(0x7_0000_00E3));
        expect(fs.existsSync(launchAgent)).toBe(true);
      },
      testModify: {
        modifiedConfigs: [{ type: 'modifier-keys', capsLock: 'control', swap: [] }],
        validateModify: async () => {
          const { data } = await testSpawn('hidutil property --get UserKeyMapping');
          expect(data).toContain(String(0x7_0000_00E0));
          expect(data).not.toContain(String(0x7_0000_00E3));
          expect(fs.readFileSync(launchAgent, 'utf8')).not.toContain('0x7000000E3');
        },
      },
      validateDestroy: async () => {
        const { data } = await testSpawn('hidutil property --get UserKeyMapping');
        expect(data).not.toContain(String(0x7_0000_0039));
        expect(fs.existsSync(launchAgent)).toBe(false);
      },
    });
  });

  it('Can remap modifier keys on GNOME', { skip: !Utils.isLinux() || !hasGnomeSession, timeout: 300000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      { type: 'modifier-keys', capsLock: 'control', swap: ['option-command'] },
    ], {
      validateApply: async () => {
        const { data } = await testSpawn('gsettings get org.gnome.desktop.input-sources xkb-options');
        expect(data).toContain('ctrl:nocaps');
        expect(data).toContain('altwin:swap_alt_win');
      },
      testModify: {
        modifiedConfigs: [{ type: 'modifier-keys', capsLock: 'escape', swap: ['command-control'] }],
        validateModify: async () => {
          const { data } = await testSpawn('gsettings get org.gnome.desktop.input-sources xkb-options');
          expect(data).toContain('caps:escape');
          expect(data).toContain('ctrl:swap_lwin_lctl');
          expect(data).not.toContain('ctrl:nocaps');
          expect(data).not.toContain('altwin:swap_alt_win');
        },
      },
      validateDestroy: async () => {
        const { data } = await testSpawn('gsettings get org.gnome.desktop.input-sources xkb-options');
        expect(data).not.toContain('caps:escape');
        expect(data).not.toContain('ctrl:swap_lwin_lctl');
      },
    });
  });
});
