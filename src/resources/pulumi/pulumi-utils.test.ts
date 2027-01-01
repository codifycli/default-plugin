import { describe, expect, it } from 'vitest';

import {
  BACKEND_REGEX,
  backendUrl,
  credentialsPath,
  isSameBackend,
  loginCommand,
  needsUserInput,
  parseCurrentBackend,
  pulumiBinDir,
} from './pulumi-utils.js';

describe('pulumi helpers', () => {
  it('accepts the backend keywords and URLs', () => {
    for (const backend of ['local', 'cloud', 's3://my-state', 'gs://bucket/prefix', 'azblob://container', 'file://~/state', 'https://pulumi.example.com']) {
      expect(BACKEND_REGEX.test(backend), backend).toBe(true);
    }

    for (const backend of ['', 'Local', 'ftp://x', 's3://a b', 's3://$(whoami)', "s3://a'b"]) {
      expect(BACKEND_REGEX.test(backend), backend).toBe(false);
    }
  });

  it('maps the keywords to the URLs pulumi login saves', () => {
    expect(backendUrl('local')).toBe('file://~');
    expect(backendUrl('cloud')).toBe('https://api.pulumi.com');
    expect(backendUrl('s3://my-state/')).toBe('s3://my-state');
    expect(isSameBackend('local', 'file://~')).toBe(true);
    expect(isSameBackend('cloud', 'https://api.pulumi.com/')).toBe(true);
    expect(isSameBackend('local', 's3://my-state')).toBe(false);
  });

  it('reads the current backend from credentials.json', () => {
    expect(parseCurrentBackend('{"current":"file://~","accessTokens":{}}')).toBe('local');
    expect(parseCurrentBackend('{"current":"https://api.pulumi.com","accessTokens":{"https://api.pulumi.com":"pul-x"}}')).toBe('cloud');
    expect(parseCurrentBackend('{"current":"s3://my-state"}')).toBe('s3://my-state');
    expect(parseCurrentBackend('{"accessTokens":{}}')).toBeNull();
    expect(parseCurrentBackend('{"current":""}')).toBeNull();
    expect(parseCurrentBackend('not json')).toBeNull();
  });

  it('builds the login command', () => {
    expect(loginCommand('local')).toBe('pulumi login --local');
    expect(loginCommand('cloud')).toBe('pulumi login');
    expect(loginCommand('s3://my-state')).toBe("pulumi login 's3://my-state'");
    expect(needsUserInput('cloud')).toBe(true);
    expect(needsUserInput('https://pulumi.example.com')).toBe(true);
    expect(needsUserInput('local')).toBe(false);
    expect(needsUserInput('s3://my-state')).toBe(false);
  });

  it('finds the install folder and the credentials file', () => {
    expect(pulumiBinDir('/home/ada')).toBe('/home/ada/.pulumi/bin');
    const previous = process.env.PULUMI_HOME;
    delete process.env.PULUMI_HOME;
    expect(credentialsPath('/home/ada')).toBe('/home/ada/.pulumi/credentials.json');
    process.env.PULUMI_HOME = '/opt/pulumi';
    expect(credentialsPath('/home/ada')).toBe('/opt/pulumi/credentials.json');
    if (previous === undefined) delete process.env.PULUMI_HOME; else process.env.PULUMI_HOME = previous;
  });
});
