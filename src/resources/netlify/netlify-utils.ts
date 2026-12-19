import { quote } from '../project-install/package-managers.js';

/** Netlify site names become <name>.netlify.app: lowercase letters, digits and dashes, up to 63 characters. */
export const NETLIFY_SITE_NAME_REGEX = /^[\da-z](?:[\da-z-]{0,61}[\da-z])?$/;

/** The Netlify API accepts a site's default domain wherever it asks for a site ID. */
export function siteDomain(name: string): string {
  return `${name}.netlify.app`;
}

export function getSiteCommand(name: string): string {
  return `netlify api getSite --data ${quote(JSON.stringify({ site_id: siteDomain(name) }))}`;
}

export function deleteSiteCommand(name: string): string {
  return `netlify api deleteSite --data ${quote(JSON.stringify({ site_id: siteDomain(name) }))}`;
}

/** Creates the site without linking the folder (the deploy names the site itself). */
export function createSiteCommand(name: string, team?: string): string {
  const account = team ? ` --account-slug ${quote(team)}` : '';
  return `netlify sites:create --name ${quote(name)}${account} --disable-linking`;
}

/** Builds the project with Netlify's build (framework detection, netlify.toml) and deploys it to production. */
export function deployCommand(name: string, publishDirectory?: string): string {
  const dir = publishDirectory ? ` --dir ${quote(publishDirectory)}` : '';
  return `netlify deploy --prod --site ${quote(name)}${dir}`;
}
