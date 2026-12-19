import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * The official @codify templates, kept in `templates/<name>/`:
 *   codify.jsonc    the config, with its comments (the header comment is the long description)
 *   template.json   what the template page shows: display name, short description, version, category, tags
 *   README.md       optional, the README on the template page
 *
 * scripts/sync-templates.ts publishes them, src/templates.test.ts checks them.
 */

export const TEMPLATES_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../templates');
export const PROFILE = 'codify';

export interface TemplateMetadata {
  name: string;
  displayName: string;
  description: string;
  version: string;
  category?: string;
  tags?: string[];
  /** The systems the template is listed for, only when the ones worked out from the config are wrong. */
  os?: Array<'macOS' | 'linux'>;
  /** What changed in this version, shown on the template page. */
  changelog?: string;
  /** The dashboard document the template is published from. Set by the first sync of a new template. */
  documentId?: string;
}

export interface TemplateFiles {
  name: string;
  dir: string;
  metadata: TemplateMetadata;
  config: string;
  readme: string | null;
}

const VERSION = /^\d+\.\d+\.\d+$/;
const NAME = /^[a-z0-9](?:[a-z0-9.-]{0,62}[a-z0-9])?$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const METADATA_KEYS = new Set(['$schema', 'name', 'displayName', 'description', 'version', 'category', 'tags', 'os', 'changelog', 'documentId']);

export function listTemplateNames(): string[] {
  return fs.readdirSync(TEMPLATES_DIR, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();
}

/** `nodejs`, `@codify/nodejs` or `templates/nodejs` all mean the folder `nodejs`. */
export function templateNameOf(arg: string): string {
  return arg.trim()
    .replace(new RegExp(`^@${PROFILE}/`), '')
    .replace(/^(\.\/)?templates\//, '')
    .replace(/\/.*$/, '');
}

export function readTemplate(name: string): TemplateFiles {
  const dir = path.join(TEMPLATES_DIR, name);
  if (!fs.existsSync(dir)) throw new Error(`No template folder templates/${name}`);
  const metadata = JSON.parse(fs.readFileSync(path.join(dir, 'template.json'), 'utf8')) as TemplateMetadata;
  const config = fs.readFileSync(path.join(dir, 'codify.jsonc'), 'utf8');
  const readmePath = path.join(dir, 'README.md');
  const readme = fs.existsSync(readmePath) ? fs.readFileSync(readmePath, 'utf8') : null;
  return { name, dir, metadata, config, readme };
}

/**
 * Parses a codify.jsonc: JSON with comments and trailing commas (what the dashboard writes). The API parses it again
 * as JSON5 when publishing.
 */
export function parseJsonc(text: string): unknown {
  let out = '';
  let i = 0;
  let inString = false;
  while (i < text.length) {
    const c = text[i];
    if (inString) {
      out += c;
      if (c === '\\') {
        out += text[i + 1] ?? '';
        i += 2;
        continue;
      }
      if (c === '"') inString = false;
      i++;
      continue;
    }
    if (c === '"') {
      inString = true;
      out += c;
      i++;
      continue;
    }
    if (c === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      if (end === -1) throw new Error('Unclosed /* comment');
      i = end + 2;
      continue;
    }
    if (c === ',' && closesNext(text, i + 1)) {
      // A trailing comma
      i++;
      continue;
    }

    out += c;
    i++;
  }

  return JSON.parse(out);
}

/** Whether the next thing after `from`, past whitespace and comments, closes an array or object. */
function closesNext(text: string, from: number): boolean {
  let i = from;
  while (i < text.length) {
    const c = text[i];
    if (/\s/.test(c)) {
      i++;
    } else if (c === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++;
    } else if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      if (end === -1) return false;
      i = end + 2;
    } else {
      return c === ']' || c === '}';
    }
  }

  return false;
}

/** Problems that would stop the template from being published. Empty when it's fine. */
export function checkTemplate(t: TemplateFiles, allNames: ReadonlySet<string>): string[] {
  const problems: string[] = [];
  const m = t.metadata;

  for (const key of Object.keys(m)) {
    if (!METADATA_KEYS.has(key)) problems.push(`template.json: unknown key "${key}"`);
  }
  if (m.name !== t.name) problems.push(`template.json: name "${m.name}" must be the folder name "${t.name}"`);
  if (!NAME.test(t.name)) problems.push('the folder name must be lowercase letters, numbers, dots and dashes');
  if (!m.displayName?.trim()) problems.push('template.json: displayName is required');
  if (!m.description?.trim()) problems.push('template.json: description is required');
  else if (m.description.trim().length > 160) problems.push(`template.json: description is ${m.description.trim().length} characters, keep it under 160`);
  if (!VERSION.test(m.version ?? '')) problems.push(`template.json: version "${m.version}" must look like 1.2.0`);
  if (m.tags !== undefined && (!Array.isArray(m.tags) || m.tags.length > 5)) problems.push('template.json: tags must be a list of at most 5');
  if (m.os !== undefined && (!Array.isArray(m.os) || m.os.length === 0 || m.os.some((o) => o !== 'macOS' && o !== 'linux'))) {
    problems.push('template.json: os must be a list of "macOS" and/or "linux"');
  }
  if (m.documentId !== undefined && !UUID.test(m.documentId)) problems.push('template.json: documentId must be a document id (uuid)');

  let blocks: unknown;
  try {
    blocks = parseJsonc(t.config);
  } catch (error) {
    problems.push(`codify.jsonc doesn't parse: ${error instanceof Error ? error.message : String(error)}`);
    return problems;
  }
  if (!Array.isArray(blocks) || blocks.length === 0) {
    problems.push('codify.jsonc must be a non-empty list of blocks');
    return problems;
  }

  for (const [index, block] of blocks.entries()) {
    const b = block as Record<string, unknown> | null;
    if (!b || typeof b !== 'object' || typeof b.type !== 'string') {
      problems.push(`codify.jsonc: block ${index + 1} has no type`);
      continue;
    }
    // Other @codify templates included by this one must be here too, so they are synced and reviewed together
    if (b.type === 'template' && typeof b.source === 'string' && b.source.startsWith(`@${PROFILE}/`)) {
      const included = templateNameOf(b.source.replace(/@\d+\.\d+\.\d+$/, ''));
      if (!allNames.has(included)) problems.push(`codify.jsonc: includes ${b.source}, which has no folder in templates/`);
    }
  }

  // Templates are public: the database refuses saved variables and secrets
  if (/\$\{\{\s*(secrets|vars)\./.test(JSON.stringify(blocks))) {
    problems.push('codify.jsonc uses saved secrets or variables (${{ secrets.* }} / ${{ vars.* }}): templates are public, use variable blocks');
  }

  return problems;
}
