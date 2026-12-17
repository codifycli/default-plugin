import { describe, expect, it } from 'vitest';

import {
  DOTNET_PATH_LINE,
  DOTNET_PATH_REGEX,
  DOTNET_ROOT_LINE,
  DOTNET_ROOT_REGEX,
  ReleaseChannel,
  TELEMETRY_LINE,
  TELEMETRY_REGEX,
  installArgs,
  matchSdk,
  parseListSdks,
  parseToolList,
  pickSdk,
  sdkVersionsFromIndex,
} from './dotnet-utils.js';

const channel = (version: string, sdk: string, type: string, phase: string): ReleaseChannel => ({
  'channel-version': version,
  'latest-sdk': sdk,
  'release-type': type,
  'support-phase': phase,
});

const INDEX: ReleaseChannel[] = [
  channel('11.0', '11.0.100-preview.3.26207.106', 'sts', 'preview'),
  channel('10.0', '10.0.101', 'lts', 'active'),
  channel('9.0', '9.0.308', 'sts', 'active'),
  channel('8.0', '8.0.416', 'lts', 'active'),
  channel('7.0', '7.0.410', 'sts', 'eol'),
];

describe('dotnet utils', () => {
  it('picks the newest released SDK for latest and lts', () => {
    expect(pickSdk(INDEX, 'latest')).toBe('10.0.101');
    expect(pickSdk(INDEX, 'lts')).toBe('10.0.101');

    // An STS release newer than the newest LTS one
    const withSts = [channel('11.0', '11.0.100', 'sts', 'active'), ...INDEX.slice(1)];
    expect(pickSdk(withSts, 'latest')).toBe('11.0.100');
    expect(pickSdk(withSts, 'lts')).toBe('10.0.101');
  });

  it('sorts channels as numbers (10.0 is newer than 9.0)', () => {
    expect(pickSdk([channel('9.0', '9.0.308', 'sts', 'active'), channel('10.0', '10.0.101', 'lts', 'active')], 'latest')).toBe('10.0.101');
    expect(sdkVersionsFromIndex(INDEX)).toEqual(['10.0.101', '9.0.308', '8.0.416', '7.0.410']);
  });

  it('returns null without a released channel', () => {
    expect(pickSdk([], 'lts')).toBeNull();
    expect(pickSdk([INDEX[0]], 'latest')).toBeNull();
  });

  it('parses dotnet --list-sdks', () => {
    const output = '8.0.416 [/home/ada/.dotnet/sdk]\r\n10.0.101 [/home/ada/.dotnet/sdk]\n11.0.100-preview.3 [/home/ada/.dotnet/sdk]\n';
    expect(parseListSdks(output)).toEqual(['8.0.416', '10.0.101', '11.0.100-preview.3']);
    expect(parseListSdks('')).toEqual([]);
  });

  it('builds install script arguments for channels and exact versions', () => {
    expect(installArgs('8')).toEqual(['--channel', '8.0']);
    expect(installArgs('8.0')).toEqual(['--channel', '8.0']);
    expect(installArgs('8.0.416')).toEqual(['--version', '8.0.416']);
  });

  it('matches channels to the newest installed SDK', () => {
    const installed = ['8.0.404', '8.0.416', '10.0.101'];
    expect(matchSdk('8.0', installed)).toBe('8.0.416');
    expect(matchSdk('8', installed)).toBe('8.0.416');
    expect(matchSdk('8.0.404', installed)).toBe('8.0.404');
    expect(matchSdk('9.0', installed)).toBeNull();
  });

  it('parses dotnet tool list -g', () => {
    const output = [
      'Package Id                Version      Commands',
      '---------------------------------------------------',
      'dotnet-ef                 9.0.0        dotnet-ef',
      'CSharpier                 1.0.2        csharpier',
      '',
    ].join('\n');
    expect(parseToolList(output)).toEqual(['dotnet-ef', 'csharpier']);
    expect(parseToolList('Package Id   Version   Commands\n----------------------\n')).toEqual([]);
    expect(parseToolList('')).toEqual([]);
  });

  it('finds the lines it writes to the shell startup file', () => {
    expect(DOTNET_ROOT_REGEX.test(`# stuff\n${DOTNET_ROOT_LINE}\n`)).toBe(true);
    expect(DOTNET_PATH_REGEX.test(`${DOTNET_PATH_LINE}\n`)).toBe(true);
    expect(TELEMETRY_REGEX.test(`${TELEMETRY_LINE}\n`)).toBe(true);
    expect(TELEMETRY_REGEX.test('# export DOTNET_CLI_TELEMETRY_OPTOUT=1')).toBe(false);
    expect(DOTNET_ROOT_REGEX.test('export DOTNET_ROOT=/usr/share/dotnet')).toBe(false);
  });
});
