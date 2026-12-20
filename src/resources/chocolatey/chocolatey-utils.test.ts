import { describe, expect, it } from 'vitest';

import {
  CHOCO_PACKAGE_REGEX,
  chocoInstallCommand,
  chocoListArgs,
  chocoSucceeded,
  chocoUninstallCommand,
  isSameChocoPackage,
  needsRestart,
  parseChocoFeedIds,
  parseChocoFeedNext,
  parseChocoList,
  uninstallChocolateyScript,
} from './chocolatey-utils.js';

describe('chocolatey utils', () => {
  it('accepts package ids', () => {
    for (const id of ['git', 'nodejs-lts', 'notepadplusplus.install', 'dotnet-8.0-sdk', 'vcredist140', 'c++']) {
      expect(CHOCO_PACKAGE_REGEX.test(id), id).toBe(true);
    }

    for (const id of ['git; rm', 'a b', '$env:x', '']) {
      expect(CHOCO_PACKAGE_REGEX.test(id), id).toBe(false);
    }
  });

  it('builds the commands with choco.exe by its full path', () => {
    expect(chocoInstallCommand('git')).toBe('& (Join-Path $(if ($env:ChocolateyInstall) { $env:ChocolateyInstall } else { Join-Path $env:ProgramData \'chocolatey\' }) \'bin\\choco.exe\') install git --yes --no-progress --limit-output');
    expect(chocoUninstallCommand('7zip')).toMatch(/ uninstall 7zip --yes --no-progress --limit-output$/);
  });

  it('lists local packages on Chocolatey 1 and 2', () => {
    expect(chocoListArgs('2.4.1\r\n')).toEqual(['list', '--limit-output']);
    expect(chocoListArgs('1.4.0')).toEqual(['list', '--local-only', '--limit-output']);
    expect(chocoListArgs('')).toEqual(['list', '--limit-output']);
  });

  it('parses choco list without chocolatey itself', () => {
    const output = '\uFEFFchocolatey|2.4.1\r\nchocolatey-core.extension|1.4.0\r\ngit|2.47.1\r\ngit.install|2.47.1\r\nGit|2.47.1\r\n7zip|24.9.0\r\n\r\n';
    expect(parseChocoList(output)).toEqual(['git', 'git.install', '7zip']);
  });

  it('ignores lines that are not packages', () => {
    expect(parseChocoList('Chocolatey v2.4.1\nWarning: something\n0 packages installed.\n')).toEqual([]);
  });

  it('compares ids without case', () => {
    expect(isSameChocoPackage('NodeJS-LTS', 'nodejs-lts')).toBe(true);
    expect(isSameChocoPackage('git', 'git.install')).toBe(false);
  });

  it('knows which exit codes are successes', () => {
    expect(chocoSucceeded(0)).toBe(true);
    expect(chocoSucceeded(3010)).toBe(true);
    expect(needsRestart(1641)).toBe(true);
    expect(chocoSucceeded(1)).toBe(false);
    expect(needsRestart(0)).toBe(false);
  });

  it('removes Chocolatey from both Paths, its variables and its folder', () => {
    const script = uninstallChocolateyScript();
    expect(script).toContain('HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment');
    expect(script).toContain('HKCU:\\Environment');
    expect(script).toContain('DoNotExpandEnvironmentNames');
    expect(script).toContain('-PropertyType ExpandString');
    expect(script).toContain('\'ChocolateyInstall\', \'ChocolateyLastPathUpdate\', \'ChocolateyToolsLocation\'');
    expect(script).toContain('Remove-Item -LiteralPath $codifyRoot -Recurse -Force');
  });

  it('parses a page of the community feed', () => {
    const xml = `<feed><title type="text">Packages</title>
      <entry><id>x</id><title type="text">GoogleChrome</title></entry>
      <entry><id>y</id><title type="text">7zip.install</title></entry>
      <link rel="next" href="https://community.chocolatey.org/api/v2/Packages?$filter=IsLatestVersion&amp;$skiptoken='1','a'" />
    </feed>`;
    expect(parseChocoFeedIds(xml)).toEqual(['GoogleChrome', '7zip.install']);
    expect(parseChocoFeedNext(xml)).toBe('https://community.chocolatey.org/api/v2/Packages?$filter=IsLatestVersion&$skiptoken=\'1\',\'a\'');
    expect(parseChocoFeedNext('<feed></feed>')).toBeUndefined();
  });
});
