import { describe, expect, it } from 'vitest';

import {
  adcPath,
  archiveUrl,
  brewSdkDir,
  detectInstall,
  isComponentManagerDisabled,
  parseActiveAccount,
  parseComponentIds,
  parseProject,
  pathLine,
} from './gcloud-utils.js';

describe('gcloud helpers', () => {
  it('builds the archive URL for each OS and CPU', () => {
    expect(archiveUrl('linux', false)).toBe('https://dl.google.com/dl/cloudsdk/channels/rapid/downloads/google-cloud-cli-linux-x86_64.tar.gz');
    expect(archiveUrl('linux', true)).toBe('https://dl.google.com/dl/cloudsdk/channels/rapid/downloads/google-cloud-cli-linux-arm.tar.gz');
    expect(archiveUrl('darwin', true)).toBe('https://dl.google.com/dl/cloudsdk/channels/rapid/downloads/google-cloud-cli-darwin-arm.tar.gz');
  });

  it('puts the SDK bin folder at the end of PATH', () => {
    expect(pathLine('/home/me/google-cloud-sdk')).toBe('export PATH="$PATH:/home/me/google-cloud-sdk/bin"');
    expect(brewSdkDir('/opt/homebrew')).toBe('/opt/homebrew/share/google-cloud-sdk');
  });

  it('parses installed components and leaves out the built-in ones', () => {
    const output = 'bq\nbundled-python3-unix\ncore\ngcloud-crc32c\ngke-gcloud-auth-plugin\ngsutil\nkubectl\n';
    expect(parseComponentIds(output)).toEqual(['gke-gcloud-auth-plugin', 'kubectl']);
    expect(parseComponentIds('WARNING: something\n\nalpha\n')).toEqual(['alpha']);
  });

  it('recognizes installs where gcloud components is turned off', () => {
    expect(isComponentManagerDisabled('ERROR: (gcloud.components.list) You cannot perform this action because the Google Cloud CLI component manager \nis disabled for this installation.')).toBe(true);
    expect(isComponentManagerDisabled('kubectl\ncore\n')).toBe(false);
  });

  it('parses the project', () => {
    expect(parseProject('my-app-prod\n')).toBe('my-app-prod');
    expect(parseProject('(unset)\n')).toBeUndefined();
    expect(parseProject('Your active configuration is: [default]\nmy-app\n')).toBe('my-app');
    expect(parseProject('')).toBeUndefined();
  });

  it('parses the active account', () => {
    expect(parseActiveAccount('me@example.com\n')).toBe('me@example.com');
    expect(parseActiveAccount('\n')).toBeUndefined();
  });

  it('finds the application default credentials', () => {
    expect(adcPath({}, '/home/me')).toBe('/home/me/.config/gcloud/application_default_credentials.json');
    expect(adcPath({ CLOUDSDK_CONFIG: '/cfg' }, '/home/me')).toBe('/cfg/application_default_credentials.json');
  });

  it('tells how gcloud was installed', () => {
    expect(detectInstall('/home/me/google-cloud-sdk/bin/gcloud', '/home/me')).toBe('codify-linux');
    expect(detectInstall('/opt/homebrew/Caskroom/gcloud-cli/550.0.0/google-cloud-sdk/bin/gcloud', '/Users/me')).toBe('homebrew');
    expect(detectInstall('/opt/homebrew/share/google-cloud-sdk/bin/gcloud', '/Users/me')).toBe('homebrew');
    expect(detectInstall('/usr/lib/google-cloud-sdk/bin/gcloud', '/home/me')).toBe('apt-or-dnf');
    expect(detectInstall('/snap/google-cloud-cli/123/bin/gcloud', '/home/me')).toBe('snap');
    expect(detectInstall('/opt/other/gcloud', '/home/me')).toBe('other');
  });
});
