import { describe, expect, it } from 'vitest';

import {
  COMMON_FEATURES,
  FEATURE_NAME_REGEX,
  RESTART_MARKER,
  disableFeatureScript,
  enableFeatureScript,
  isSameFeature,
  listEnabledFeaturesScript,
  parseFeatureList,
  restartNeeded,
} from './features-utils.js';

describe('windows-features utils', () => {
  it('parses the enabled features', () => {
    expect(parseFeatureList('\uFEFFMicrosoft-Windows-Subsystem-Linux\r\nVirtualMachinePlatform\r\n\r\nvirtualmachineplatform\r\nNetFx4-AdvSrvs\r\n'))
      .toEqual(['Microsoft-Windows-Subsystem-Linux', 'VirtualMachinePlatform', 'NetFx4-AdvSrvs']);
    expect(parseFeatureList('')).toEqual([]);
  });

  it('lists features without an administrator', () => {
    expect(listEnabledFeaturesScript()).toContain('Win32_OptionalFeature');
    expect(listEnabledFeaturesScript()).not.toContain('Get-WindowsOptionalFeature');
  });

  it('enables and disables without restarting, and says when a restart is needed', () => {
    expect(enableFeatureScript('VirtualMachinePlatform')).toBe([
      '$codifyResult = Enable-WindowsOptionalFeature -Online -FeatureName \'VirtualMachinePlatform\' -All -NoRestart -ErrorAction Stop',
      `if ($codifyResult.RestartNeeded) { '${RESTART_MARKER}' }`,
    ].join('\n'));
    expect(disableFeatureScript('Containers')).toContain('Disable-WindowsOptionalFeature -Online -FeatureName \'Containers\' -NoRestart');
    expect(restartNeeded(`some output\r\n${RESTART_MARKER}\r\n`)).toBe(true);
    expect(restartNeeded('')).toBe(false);
  });

  it('compares names without case and validates them', () => {
    expect(isSameFeature('microsoft-hyper-v-all', 'Microsoft-Hyper-V-All')).toBe(true);
    expect(FEATURE_NAME_REGEX.test('Microsoft-Windows-Subsystem-Linux')).toBe(true);
    expect(FEATURE_NAME_REGEX.test('a; Remove-Item')).toBe(false);
  });

  it('suggests valid, unique feature names', () => {
    expect(new Set(COMMON_FEATURES.map((name) => name.toLowerCase())).size).toBe(COMMON_FEATURES.length);
    for (const name of COMMON_FEATURES) {
      expect(FEATURE_NAME_REGEX.test(name), name).toBe(true);
    }
  });
});
