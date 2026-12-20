import { z } from '@codifycli/plugin-core';
import { describe, expect, it } from 'vitest';

import { SETTINGS, SETTING_NAMES, SettingDefinition, buildReadScript, buildWriteScript, parseReadOutput, registryValues } from './settings-table.js';
import { schema } from './windows-settings.js';

describe('windows-settings table', () => {
  it('has one entry per parameter', () => {
    const { properties } = z.toJSONSchema(schema) as { properties: Record<string, unknown> };
    expect([...SETTING_NAMES].sort()).toEqual(Object.keys(properties).sort());
  });

  it('only writes the current user\'s registry', () => {
    for (const value of registryValues()) {
      expect(value.startsWith('HKCU:\\'), value).toBe(true);
    }
  });

  it.each(SETTING_NAMES)('%s reads back what it writes', (name) => {
    const setting = SETTINGS[name] as SettingDefinition;
    const property = (z.toJSONSchema(schema) as { properties: Record<string, { enum?: string[]; type?: string; maximum?: number; minimum?: number }> }).properties[name];
    const samples = property.enum ?? (property.type === 'boolean' ? [true, false] : [property.minimum!, property.maximum!]);
    for (const sample of samples) {
      const [first] = setting.toRegistry(sample);
      expect(setting.fromRegistry(first), `${name} = ${String(sample)}`).toEqual(sample);
    }
  });

  it('maps the documented registry values', () => {
    expect(SETTINGS.appsTheme.toRegistry('dark')).toEqual([0]);
    expect(SETTINGS.appsTheme.fromRegistry(1)).toBe('light');
    expect(SETTINGS.showFileExtensions.toRegistry(true)).toEqual([0]);
    expect(SETTINGS.showFileExtensions.fromRegistry(1)).toBe(false);
    expect(SETTINGS.showHiddenFiles.toRegistry(false)).toEqual([2]);
    expect(SETTINGS.taskbarAlignment.toRegistry('left')).toEqual([0]);
    expect(SETTINGS.searchBoxMode.toRegistry('iconAndLabel')).toEqual([3]);
    expect(SETTINGS.mouseAcceleration.toRegistry(true)).toEqual(['1', '6', '10']);
    expect(SETTINGS.mouseAcceleration.toRegistry(false)).toEqual(['0', '0', '0']);
    expect(SETTINGS.keyRepeatRate.toRegistry(20)).toEqual(['20']);
  });

  it('uses Windows\' default when a value isn\'t set', () => {
    expect(SETTINGS.showFileExtensions.fromRegistry(undefined)).toBe(false);
    expect(SETTINGS.showHiddenFiles.fromRegistry(undefined)).toBe(false);
    expect(SETTINGS.taskbarAlignment.fromRegistry(undefined)).toBe('center');
    expect(SETTINGS.keyRepeatDelay.fromRegistry(undefined)).toBe(1);
    expect(SETTINGS.mouseAcceleration.fromRegistry(undefined)).toBe(true);
  });

  it('leaves out data it doesn\'t know', () => {
    expect(SETTINGS.searchBoxMode.fromRegistry(7)).toBeUndefined();
    expect(SETTINGS.showHiddenFiles.fromRegistry(5)).toBeUndefined();
  });

  it('builds the read script and parses its output', () => {
    const script = buildReadScript(['appsTheme', 'keyRepeatRate']);
    expect(script).toContain('$codifyOut[\'appsTheme\'] = (Get-ItemProperty -LiteralPath \'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize\' -Name \'AppsUseLightTheme\' -ErrorAction SilentlyContinue).\'AppsUseLightTheme\'');
    expect(script.endsWith('$codifyOut | ConvertTo-Json -Compress')).toBe(true);

    expect(parseReadOutput('{"appsTheme":0,"keyRepeatRate":"20","searchBoxMode":null}\r\n', ['appsTheme', 'keyRepeatRate', 'searchBoxMode']))
      .toEqual({ appsTheme: 'dark', keyRepeatRate: 20, searchBoxMode: 'box' });
  });

  it('builds the write script', () => {
    expect(buildWriteScript('taskbarAlignment', 'left')).toBe([
      'if (-not (Test-Path -LiteralPath \'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced\')) { New-Item -Path \'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced\' -Force | Out-Null }',
      'New-ItemProperty -LiteralPath \'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced\' -Name \'TaskbarAl\' -PropertyType DWord -Value 0 -Force | Out-Null',
    ].join('\n'));

    const mouse = buildWriteScript('mouseAcceleration', false);
    expect(mouse.match(/New-ItemProperty/g)).toHaveLength(3);
    expect(mouse).toContain('-Name \'MouseThreshold2\' -PropertyType String -Value \'0\'');
  });
});
