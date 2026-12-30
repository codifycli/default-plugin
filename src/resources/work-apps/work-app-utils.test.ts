import { describe, expect, it } from 'vitest';

import { aptSourceFailed, packageFileName, packageFormatFor, slackDownloadUrl, zoomDownloadUrl } from './work-app-utils.js';

describe('packageFormatFor', () => {
  const none = { arch: false, debian: false, redhat: false };

  it('picks the format of the distribution family', () => {
    expect(packageFormatFor({ ...none, debian: true }, ['deb', 'rpm'])).toBe('deb');
    expect(packageFormatFor({ ...none, redhat: true }, ['deb', 'rpm'])).toBe('rpm');
    expect(packageFormatFor({ ...none, arch: true }, ['deb', 'rpm', 'pacman'])).toBe('pacman');
  });

  it('returns null when the vendor has no package for it', () => {
    expect(packageFormatFor({ ...none, arch: true }, ['deb', 'rpm'])).toBeNull();
    expect(packageFormatFor(none, ['deb', 'rpm', 'pacman'])).toBeNull();
  });
});

describe('packageFileName', () => {
  it('uses the extension the package manager expects', () => {
    expect(packageFileName('zoom', 'deb')).toBe('zoom.deb');
    expect(packageFileName('zoom', 'rpm')).toBe('zoom.rpm');
    expect(packageFileName('zoom', 'pacman')).toBe('zoom.pkg.tar.xz');
  });
});

describe('slackDownloadUrl', () => {
  it('takes the link from the answer', () => {
    const url = 'https://downloads.slack-edge.com/desktop-releases/linux/x64/4.47.69/slack-desktop-4.47.69-amd64.deb';
    expect(slackDownloadUrl({ download_url: url, version: '4.47.69' }, 'deb')).toBe(url);
  });

  it('builds the link from the version when there is none, or it is for another format or host', () => {
    expect(slackDownloadUrl({ version: '4.47.69' }, 'deb'))
      .toBe('https://downloads.slack-edge.com/desktop-releases/linux/x64/4.47.69/slack-desktop-4.47.69-amd64.deb');
    expect(slackDownloadUrl({ download_url: 'https://example.com/slack.rpm', version: '4.47.69' }, 'rpm'))
      .toBe('https://downloads.slack-edge.com/desktop-releases/linux/x64/4.47.69/slack-4.47.69-0.1.el8.x86_64.rpm');
    expect(slackDownloadUrl({ download_url: 'https://downloads.slack-edge.com/x/Slack.dmg', version: '4.47.69' }, 'deb'))
      .toMatch(/slack-desktop-4\.47\.69-amd64\.deb$/);
  });

  it('fails without a link or a version', () => {
    expect(() => slackDownloadUrl({}, 'deb')).toThrow(/release service/);
    expect(() => slackDownloadUrl(null, 'deb')).toThrow(/release service/);
    expect(() => slackDownloadUrl({ version: '$(rm -rf /)' }, 'deb')).toThrow(/release service/);
  });
});

describe('zoomDownloadUrl', () => {
  it('links to the newest package of each format', () => {
    expect(zoomDownloadUrl('deb')).toBe('https://zoom.us/client/latest/zoom_amd64.deb');
    expect(zoomDownloadUrl('rpm')).toBe('https://zoom.us/client/latest/zoom_x86_64.rpm');
    expect(zoomDownloadUrl('pacman')).toBe('https://zoom.us/client/latest/zoom_x86_64.pkg.tar.xz');
  });
});

describe('aptSourceFailed', () => {
  it('reads key and download errors from apt-get update', () => {
    expect(aptSourceFailed('Hit:1 https://packagecloud.io/slacktechnologies/slack/debian jessie InRelease\nReading package lists...', false)).toBe(false);
    expect(aptSourceFailed('W: GPG error: https://packagecloud.io/slacktechnologies/slack/debian jessie InRelease: NO_PUBKEY C6ABDCF64DB9A0B2', false)).toBe(true);
    expect(aptSourceFailed('Err:1 https://packagecloud.io/slacktechnologies/slack/debian jessie InRelease\n  404  Not Found', false)).toBe(true);
    expect(aptSourceFailed('', true)).toBe(true);
  });
});
