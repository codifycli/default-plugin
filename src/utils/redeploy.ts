import { z } from '@codifycli/plugin-core';

/** The redeploy flag shared by the deploy resources (cloudflare-worker, vercel-project, netlify-site, github-pages). */
export const redeploySchema = z
  .boolean()
  .optional()
  .describe('Deploy again on every apply, even when the site already exists, to put your latest changes online. Without it the site is only deployed the first time.');

type CommandType = 'destroy' | 'import' | 'plan' | 'validationPlan';

/**
 * Adds redeploy to the refreshed state of a site that exists. A plan reports it as false, so a config with
 * redeploy: true plans a modify and deploys again. The check that runs right after the apply (validationPlan) reports
 * it as asked, so the apply counts as done. Destroy and import never see it.
 */
export function withRedeploy<T extends object>(
  current: T | null,
  redeploy: boolean | undefined,
  commandType: CommandType,
): (T & { redeploy?: boolean }) | null {
  if (!current || redeploy === undefined || commandType === 'destroy' || commandType === 'import') {
    return current;
  }

  return { ...current, redeploy: commandType === 'validationPlan' ? redeploy : false };
}
