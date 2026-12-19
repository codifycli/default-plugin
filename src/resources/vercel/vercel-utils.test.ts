import { describe, expect, it } from 'vitest';

import { deleteProjectCommand, deployCommands, inspectProjectCommand, VERCEL_PROJECT_NAME_REGEX } from './vercel-utils.js';

describe('vercel utils', () => {
  it('validates project names', () => {
    expect(VERCEL_PROJECT_NAME_REGEX.test('my-website')).toBe(true);
    expect(VERCEL_PROJECT_NAME_REGEX.test('my_site.v2')).toBe(true);
    expect(VERCEL_PROJECT_NAME_REGEX.test('My-Website')).toBe(false);
    expect(VERCEL_PROJECT_NAME_REGEX.test('')).toBe(false);
  });

  it('builds the commands, with a team when one is set', () => {
    expect(inspectProjectCommand('my-site')).toBe("vercel project inspect 'my-site'");
    expect(inspectProjectCommand('my-site', 'acme')).toBe("vercel project inspect 'my-site' --scope 'acme'");
    expect(deployCommands('my-site')).toEqual({
      create: "vercel project create 'my-site'",
      link: "vercel link --yes --project 'my-site'",
      deploy: 'vercel deploy --prod --yes',
    });
    expect(deployCommands('my-site', 'acme').deploy).toBe("vercel deploy --prod --yes --scope 'acme'");
    expect(deleteProjectCommand('my-site')).toBe("vercel project delete 'my-site' --confirm-name 'my-site'");
  });
});
