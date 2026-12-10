import { quote } from '../project-install/package-managers.js';

/** Vercel project names: lowercase letters, digits, dots, underscores and dashes, up to 100 characters. */
export const VERCEL_PROJECT_NAME_REGEX = /^[\d._a-z-]{1,100}$/;

/** `--scope <team>` when a team is set, so commands don't stop to ask which team to use. */
export function scopeFlag(team?: string): string {
  return team ? ` --scope ${quote(team)}` : '';
}

export function inspectProjectCommand(name: string, team?: string): string {
  return `vercel project inspect ${quote(name)}${scopeFlag(team)}`;
}

/** Commands that create the project, link the folder to it and deploy it to production. */
export function deployCommands(name: string, team?: string): { create: string; deploy: string; link: string } {
  const scope = scopeFlag(team);
  return {
    create: `vercel project create ${quote(name)}${scope}`,
    link: `vercel link --yes --project ${quote(name)}${scope}`,
    deploy: `vercel deploy --prod --yes${scope}`,
  };
}

/** Deletes the project and its deployments. --confirm-name answers the confirmation the CLI otherwise asks for. */
export function deleteProjectCommand(name: string, team?: string): string {
  return `vercel project delete ${quote(name)} --confirm-name ${quote(name)}${scopeFlag(team)}`;
}
