import { describe, expect, it } from 'vitest';

import { cloudflareSiteUrl, findUrls, netlifySiteUrl, vercelSiteUrl } from './deploy-url.js';

describe('deploy URLs', () => {
  it('finds addresses without escape codes or trailing punctuation', () => {
    expect(findUrls('\u001B[1mhttps://a.example.com/path\u001B[22m) and (https://b.example.com)')).toEqual([
      'https://a.example.com/path',
      'https://b.example.com',
    ]);
  });

  it('takes the workers.dev address from wrangler deploy', () => {
    const output = `
Uploaded myresume (7.30 sec)
To learn more, visit https://developers.cloudflare.com/workers/
Deployed myresume triggers (1.02 sec)
  https://myresume.someone.workers.dev
Current Version ID: 1b2c`;
    expect(cloudflareSiteUrl(output)).toBe('https://myresume.someone.workers.dev');
    expect(cloudflareSiteUrl('✘ [ERROR] see https://developers.cloudflare.com/')).toBeUndefined();
  });

  it('prefers the aliased address of a Vercel deploy', () => {
    const output = `
🔍  Inspect: https://vercel.com/team/my-site/AbC123 [2s]
✅  Production: https://my-site-1a2b3c-team.vercel.app [2s]
🔗  Aliased: https://my-site.vercel.app [2s]`;
    expect(vercelSiteUrl(output)).toBe('https://my-site.vercel.app');
    expect(vercelSiteUrl('✅  Production: https://my-site-1a2b3c-team.vercel.app [2s]')).toBe('https://my-site-1a2b3c-team.vercel.app');
  });

  it('takes the site address of a Netlify deploy, not the deploy permalink', () => {
    expect(netlifySiteUrl(`
Build logs:         https://app.netlify.com/projects/my-site/deploys/abc
Unique deploy URL:  https://abc123--my-site.netlify.app
Deployed to production URL: https://my-site.netlify.app`)).toBe('https://my-site.netlify.app');
    expect(netlifySiteUrl('Website URL:       https://my-site.netlify.app')).toBe('https://my-site.netlify.app');
    expect(netlifySiteUrl('Unique deploy URL: https://abc--my-site.netlify.app\nhttps://my-site.netlify.app')).toBe('https://my-site.netlify.app');
  });
});
