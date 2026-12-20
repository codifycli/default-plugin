import { describe, expect, it } from 'vitest';

import { isSameBucketEntry } from './buckets-parameter.js';
import { schema } from './scoop.js';
import {
  APP_REGEX,
  appInstallCommand,
  appName,
  appUninstallCommand,
  appsLikeDesired,
  bucketAddCommand,
  bucketRemoveCommand,
  bucketsLikeDesired,
  installScoopCommand,
  isSameApp,
  isSameBucketUrl,
  parseScoopExport,
  uninstallScoopCommand,
} from './scoop-utils.js';

const EXPORT = `\uFEFF{
  "buckets": [
    { "Name": "main", "Source": "https://github.com/ScoopInstaller/Main", "Updated": "2026-12-01T10:00:00", "Manifests": 1400 },
    { "Name": "mine", "Source": "https://github.com/me/scoop-bucket.git", "Updated": "2026-12-01T10:00:00", "Manifests": 3 }
  ],
  "apps": [
    { "Info": "", "Source": "main", "Name": "git", "Version": "2.47.1", "Updated": "2026-12-01T10:00:00" },
    { "Info": "", "Source": "extras", "Name": "vscode", "Version": "1.96.0", "Updated": "2026-12-01T10:00:00" }
  ]
}`;

describe('scoop utils', () => {
  it('parses scoop export', () => {
    expect(parseScoopExport(EXPORT)).toEqual({
      apps: [
        { name: 'git', source: 'main', version: '2.47.1' },
        { name: 'vscode', source: 'extras', version: '1.96.0' },
      ],
      buckets: [
        { name: 'main', source: 'https://github.com/ScoopInstaller/Main' },
        { name: 'mine', source: 'https://github.com/me/scoop-bucket.git' },
      ],
    });
  });

  it('parses the export of old Scoop versions', () => {
    expect(parseScoopExport('7zip (v:19.00) [main]\r\ngit (v:2.43.0) *global* [main]\r\n')).toEqual({
      apps: [
        { name: '7zip', source: 'main', version: '19.00' },
        { name: 'git', source: 'main', version: '2.43.0' },
      ],
      buckets: [],
    });
  });

  it('parses an export with nothing installed', () => {
    expect(parseScoopExport('{ "buckets": [], "apps": [] }')).toEqual({ apps: [], buckets: [] });
  });

  it('names apps without bucket or version', () => {
    expect(appName('extras/vscode')).toBe('vscode');
    expect(appName('nodejs@20.11.0')).toBe('nodejs');
    expect(appName('versions/python@3.12.1')).toBe('python');
    expect(isSameApp('extras/VSCode', 'vscode')).toBe(true);
    expect(isSameApp('git', 'git-lfs')).toBe(false);
  });

  it('validates apps', () => {
    for (const app of ['git', 'extras/vscode', 'nodejs@20.11.0', 'nerd-fonts/JetBrainsMono-NF', 'notepadplusplus']) {
      expect(APP_REGEX.test(app), app).toBe(true);
    }

    for (const app of ['git; rm', 'a b', 'https://example.com/app.json', '']) {
      expect(APP_REGEX.test(app), app).toBe(false);
    }
  });

  it('accepts known and custom buckets', () => {
    expect(schema.safeParse({ buckets: ['extras', { name: 'mine', url: 'https://github.com/me/bucket' }] }).success).toBe(true);
    expect(schema.safeParse({ buckets: ['extras; rm'] }).success).toBe(false);
  });

  it('writes installed items like the config', () => {
    const { apps, buckets } = parseScoopExport(EXPORT);
    expect(appsLikeDesired(apps, ['extras/vscode'])).toEqual(['git', 'extras/vscode']);
    expect(bucketsLikeDesired(buckets, ['Main', { name: 'mine', url: 'https://github.com/me/scoop-bucket' }])).toEqual([
      'Main',
      { name: 'mine', url: 'https://github.com/me/scoop-bucket.git' },
    ]);
  });

  it('compares buckets by name, and by url when both give one', () => {
    expect(isSameBucketEntry('extras', { name: 'extras', url: 'https://x' })).toBe(true);
    expect(isSameBucketEntry({ name: 'mine', url: 'https://github.com/me/b.git' }, { name: 'mine', url: 'https://github.com/me/b/' })).toBe(true);
    expect(isSameBucketEntry({ name: 'mine', url: 'https://github.com/me/b' }, { name: 'mine', url: 'https://github.com/you/b' })).toBe(false);
    expect(isSameBucketUrl('HTTPS://github.com/Me/B', 'https://github.com/me/b.git')).toBe(true);
  });

  it('builds the commands', () => {
    const scoop = '& (Join-Path $(if ($env:SCOOP) { $env:SCOOP } else { Join-Path $env:USERPROFILE \'scoop\' }) \'shims\\scoop.ps1\')';
    expect(appInstallCommand('extras/vscode')).toBe(`${scoop} install extras/vscode`);
    expect(appUninstallCommand('extras/vscode@1.2')).toBe(`${scoop} uninstall vscode`);
    expect(bucketAddCommand('extras')).toBe(`${scoop} bucket add extras`);
    expect(bucketAddCommand({ name: 'mine', url: 'https://github.com/me/b' })).toBe(`${scoop} bucket add mine 'https://github.com/me/b'`);
    expect(bucketRemoveCommand({ name: 'mine', url: 'x' })).toBe(`${scoop} bucket rm mine`);
  });

  it('runs the installer with -RunAsAdmin only as an administrator', () => {
    expect(installScoopCommand('C:\\Temp\\install.ps1')).toContain('if ($codifyAdmin) { & \'C:\\Temp\\install.ps1\' -RunAsAdmin } else { & \'C:\\Temp\\install.ps1\' }');
  });

  it('answers the question of the uninstaller', () => {
    const command = uninstallScoopCommand();
    expect(command.startsWith('function Read-Host { \'y\' }')).toBe(true);
    expect(command).toContain('apps\\scoop\\current\\bin\\uninstall.ps1\') $false $false');
  });
});
