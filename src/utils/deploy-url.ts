import { CodifyCliSender } from '@codifycli/plugin-core';
import { stripVTControlCharacters } from 'node:util';

const URL_PATTERN = /https:\/\/[\w.-]+(?:\/[^\s"'<>)\]]*)?/g;

/** The https addresses in a command's output, in order (escape codes removed). */
export function findUrls(output: string): string[] {
  return stripVTControlCharacters(output).match(URL_PATTERN) ?? [];
}

/** wrangler deploy (also through opennextjs-cloudflare deploy) prints the workers.dev address last. */
export function cloudflareSiteUrl(output: string): string | undefined {
  return findUrls(output).findLast((url) => new URL(url).hostname.endsWith('.workers.dev'));
}

/**
 * vercel deploy --prod prints the deployment's own address ("Production: https://app-1a2b3c-team.vercel.app"), then
 * the project's address it was aliased to ("Aliased: https://app.vercel.app"), which is the one to share.
 */
export function vercelSiteUrl(output: string): string | undefined {
  const text = stripVTControlCharacters(output);
  const aliased = [...text.matchAll(/Aliased:\s*(https:\/\/\S+)/g)].at(-1)?.[1];
  return aliased ?? findUrls(text).findLast((url) => new URL(url).hostname.endsWith('.vercel.app'));
}

/**
 * netlify deploy --prod prints the site's address ("Deployed to production URL: https://site.netlify.app", "Website
 * URL" in older versions) next to the address of the deploy itself (https://<id>--site.netlify.app).
 */
export function netlifySiteUrl(output: string): string | undefined {
  const text = stripVTControlCharacters(output);
  const labelled = [...text.matchAll(/(?:production URL|Website URL):\s*(https:\/\/\S+)/gi)].at(-1)?.[1];
  return labelled ?? findUrls(text).findLast((url) => {
    const { hostname } = new URL(url);
    return hostname.endsWith('.netlify.app') && !hostname.includes('--');
  });
}

/** Shows the site's address in the summary after the apply, so it doesn't get lost in the deploy's output. */
export function announceSite(resourceType: string, url: string | undefined, when?: string): void {
  if (url) {
    CodifyCliSender.sendApplyNote(when ? `Your site will be live at ${url} ${when}.` : `Your site is live at ${url}`, resourceType);
  }
}
