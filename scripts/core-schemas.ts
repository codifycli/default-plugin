import { NoticeSchema, ProjectSchema, TemplateSchema, VariableSchema } from '@codifycli/schemas';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

/**
 * The core config blocks of the CLI (project, template, variable, notice). The CLI handles them itself and never sends
 * them to a plugin, but they go in dist/schemas.json so editors validate whole config files. Their registry rows come
 * from the CLI's `npm run upload:core-resources`, not from this plugin's deploy.
 */
export const CORE_SCHEMAS = [ProjectSchema, TemplateSchema, VariableSchema, NoticeSchema]
  .map(({ $id: _id, $schema: _schema, ...schema }) => schema);

export const CORE_TYPES = new Set(
  CORE_SCHEMAS.map((schema) => (schema.properties as { type: { const: string } }).type.const),
);

/**
 * The core schemas are copied from the installed @codifycli/schemas, so an old version deploys old schemas. Returns a
 * warning when a newer version is published (Dependabot bumps it daily), or null.
 */
export function latestSchemasWarning(): string | null {
  const require = createRequire(import.meta.url);
  const installed: string = require('@codifycli/schemas/package.json').version;
  let latest: string;
  try {
    latest = execFileSync('npm', ['view', '@codifycli/schemas', 'version'], { encoding: 'utf8' }).trim();
  } catch {
    return null;
  }

  return installed === latest
    ? null
    : `@codifycli/schemas ${installed} is installed but ${latest} is published, so dist/schemas.json gets the core schemas `
      + `(project, template, variable, notice) of ${installed}. Merge Dependabot's update, or run \`npm install @codifycli/schemas@${latest}\`.`;
}
