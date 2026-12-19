/**
 * Publishes the templates in templates/<profile>/<name>/ to the Codify registry as @<profile>/<name>.
 *
 *   npx tsx scripts/sync-templates.ts                                     every template
 *   npx tsx scripts/sync-templates.ts nodejs @github-projects/openclaw     only these (a bare name is in codify)
 *   npx tsx scripts/sync-templates.ts --dry-run             check what would be published, change nothing
 *
 * Needs TEMPLATE_SYNC_API_KEY (from the deploy secrets, in .env for local runs). CODIFY_API_URL overrides the API
 * (default https://api.codifycli.com).
 *
 * Each template goes to the API worker's PUT /v1/templates/<name> (with its profile), which writes codify.jsonc into the template's dashboard
 * document and publishes a new version when the config or the page (template.json, README.md) changed. A change
 * needs a higher version in template.json; a template that didn't change is left alone, so syncing everything is safe.
 */
import 'dotenv/config';

import { checkTemplate, listTemplates, readTemplate, sourceOf, TemplateFiles, TemplateRef, templateRefOf } from './templates.js';

interface SyncResult {
  source: string;
  status: 'unchanged' | 'published' | 'would_publish';
  version: string;
  publishedVersion: string | null;
  changes: string[];
  documentId: string | null;
  documentUpdated: boolean;
  url: string;
}

function parseArgs(argv: string[]) {
  const names: string[] = [];
  let dryRun = false;
  for (const arg of argv) {
    if (arg === '--dry-run') dryRun = true;
    else if (arg.startsWith('--')) throw new Error(`Unknown option ${arg}`);
    else names.push(...arg.split(/[\s,]+/).filter(Boolean));
  }
  return { refs: names.map(templateRefOf), dryRun };
}

async function sync(apiUrl: string, apiKey: string, t: TemplateFiles, dryRun: boolean): Promise<SyncResult> {
  const m = t.metadata;
  const url = new URL(`/v1/templates/${encodeURIComponent(t.name)}`, apiUrl);
  if (dryRun) url.searchParams.set('dryRun', 'true');
  const response = await fetch(url, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      profile: t.profile,
      displayName: m.displayName,
      description: m.description,
      version: m.version,
      config: t.config,
      readme: t.readme,
      category: m.category ?? null,
      tags: m.tags ?? [],
      os: m.os ?? null,
      changelog: m.changelog ?? null,
      documentId: m.documentId ?? null,
    }),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${response.status}: ${text}`);
  return JSON.parse(text) as SyncResult;
}

function describe(result: SyncResult, dryRun: boolean): string {
  const changes = result.changes.join(', ');
  const was = result.publishedVersion ? ` (${dryRun ? 'now' : 'was'} ${result.publishedVersion})` : '';
  const document = result.documentUpdated ? (dryRun ? ', dashboard document differs' : ', dashboard document updated') : '';
  switch (result.status) {
    case 'published': {
      return `published ${result.version}${was}: ${changes}${document}`;
    }

    case 'would_publish': {
      return `would publish ${result.version}${was}: ${changes}${document}`;
    }

    default: {
      return `unchanged (${result.version})${document}`;
    }
  }
}

async function main() {
  const { refs, dryRun } = parseArgs(process.argv.slice(2));
  const apiKey = process.env.TEMPLATE_SYNC_API_KEY;
  const apiUrl = process.env.CODIFY_API_URL || 'https://api.codifycli.com';
  if (!apiKey) throw new Error('TEMPLATE_SYNC_API_KEY is not set (see codify-infrastructure/scripts/deploy-secrets)');

  const all = listTemplates();
  const known = (ref: TemplateRef) => all.some((r) => r.profile === ref.profile && r.name === ref.name);
  const unknown = refs.filter((r) => !known(r));
  if (unknown.length > 0) {
    throw new Error(`No template ${unknown.map((r) => `templates/${r.profile}/${r.name}`).join(', ')}`);
  }
  const selected = refs.length > 0
    ? refs.filter((r, i) => refs.findIndex((o) => sourceOf(o) === sourceOf(r)) === i)
    : all;

  console.log(`${dryRun ? 'Checking' : 'Syncing'} ${selected.length} template(s) with ${apiUrl}\n`);

  const failures: string[] = [];
  const newDocuments: string[] = [];
  for (const ref of selected) {
    const source = sourceOf(ref);
    let template: TemplateFiles;
    try {
      template = readTemplate(ref);
    } catch (error) {
      failures.push(`${source}: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }

    const problems = checkTemplate(template, all);
    if (problems.length > 0) {
      failures.push(`${source}:\n${problems.map((p) => `    - ${p}`).join('\n')}`);
      console.log(`✗ ${source}: ${problems.length} problem(s)`);
      continue;
    }

    try {
      // eslint-disable-next-line no-await-in-loop
      const result = await sync(apiUrl, apiKey, template, dryRun);
      console.log(`${result.status === 'unchanged' ? '·' : '✓'} ${source}: ${describe(result, dryRun)}`);
      if (result.documentId && !template.metadata.documentId) newDocuments.push(`templates/${ref.profile}/${ref.name}: "documentId": "${result.documentId}"`);
    } catch (error) {
      failures.push(`${source}: ${error instanceof Error ? error.message : String(error)}`);
      console.log(`✗ ${source}: failed`);
    }
  }

  if (newDocuments.length > 0) {
    console.log(`\nNew templates got a dashboard document. Add it to their template.json:\n${newDocuments.map((d) => `  ${d}`).join('\n')}`);
  }

  if (failures.length > 0) {
    console.error(`\n${failures.length} template(s) failed:\n${failures.map((f) => `  ${f}`).join('\n')}`);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
