import { describe, expect, it } from 'vitest';

import { NETLIFY_SITE_NAME_REGEX, createSiteCommand, deleteSiteCommand, deployCommand, getSiteCommand } from './netlify-utils.js';

describe('netlify utils', () => {
  it('validates site names', () => {
    expect(NETLIFY_SITE_NAME_REGEX.test('my-site')).toBe(true);
    expect(NETLIFY_SITE_NAME_REGEX.test('-my-site')).toBe(false);
    expect(NETLIFY_SITE_NAME_REGEX.test('my_site')).toBe(false);
    expect(NETLIFY_SITE_NAME_REGEX.test('My-Site')).toBe(false);
  });

  it('looks sites up by their netlify.app domain', () => {
    expect(getSiteCommand('my-site')).toBe(`netlify api getSite --data '{"site_id":"my-site.netlify.app"}'`);
    expect(deleteSiteCommand('my-site')).toBe(`netlify api deleteSite --data '{"site_id":"my-site.netlify.app"}'`);
  });

  it('builds the create and deploy commands', () => {
    expect(createSiteCommand('my-site')).toBe("netlify sites:create --name 'my-site' --disable-linking");
    expect(createSiteCommand('my-site', 'acme')).toBe("netlify sites:create --name 'my-site' --account-slug 'acme' --disable-linking");
    expect(deployCommand('my-site')).toBe("netlify deploy --prod --site 'my-site'");
    expect(deployCommand('my-site', 'dist')).toBe("netlify deploy --prod --site 'my-site' --dir 'dist'");
  });
});
