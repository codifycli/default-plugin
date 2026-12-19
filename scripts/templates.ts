import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * The official templates, kept in `templates/<profile>/<name>/` and published as `@<profile>/<name>` (codify: Codify's
 * own templates, github-projects: setups of popular open source projects):
 *   codify.jsonc    the config, with its comments
 *   template.json   what the template page shows: display name, short description, version, category, tags
 *   README.md       optional, the long description on the template page
 *
 * scripts/sync-templates.ts publishes them, src/templates.test.ts checks them.
 */

export const TEMPLATES_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../templates');
/** The profile of a template named without one (`nodejs`), like the CLI and the API. */
export const DEFAULT_PROFILE = 'codify';

/** A template of the repository: `templates/<profile>/<name>/`, published as `@<profile>/<name>`. */
export interface TemplateRef {
  profile: string;
  name: string;
}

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
  /**
   * The dashboard document the template is published from. Pre-generated for a new template (`crypto.randomUUID()`):
   * the first sync creates the document with this id.
   */
  documentId?: string;
}

export interface TemplateFiles extends TemplateRef {
  dir: string;
  metadata: TemplateMetadata;
  config: string;
  readme: string | null;
}

const VERSION = /^\d+\.\d+\.\d+$/;
const NAME = /^[a-z0-9](?:[a-z0-9.-]{0,62}[a-z0-9])?$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const METADATA_KEYS = new Set(['$schema', 'name', 'displayName', 'description', 'version', 'category', 'tags', 'os', 'changelog', 'documentId']);

export function sourceOf(ref: TemplateRef): string {
  return `@${ref.profile}/${ref.name}`;
}

function subfolders(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
}

/** Every template of the repository, by profile then name. */
export function listTemplates(): TemplateRef[] {
  return subfolders(TEMPLATES_DIR).flatMap((profile) =>
    subfolders(path.join(TEMPLATES_DIR, profile)).map((name) => ({ profile, name })));
}

/**
 * The template an argument names: `@github-projects/openclaw`, `github-projects/openclaw` or
 * `templates/github-projects/openclaw` (a file inside it too). A bare name (`nodejs`) or `@codify/nodejs` is in codify.
 * A version (`@codify/nodejs@1.2.0`) is ignored.
 */
export function templateRefOf(arg: string): TemplateRef {
  const parts = arg.trim()
    .replace(/^(\.\/)?templates\//, '')
    .replace(/^@/, '')
    .replace(/@\d+\.\d+\.\d+$/, '')
    .split('/');
  return parts.length === 1
    ? { profile: DEFAULT_PROFILE, name: parts[0] }
    : { profile: parts[0], name: parts[1] };
}

export function readTemplate(ref: TemplateRef): TemplateFiles {
  const dir = path.join(TEMPLATES_DIR, ref.profile, ref.name);
  if (!fs.existsSync(dir)) throw new Error(`No template folder templates/${ref.profile}/${ref.name}`);
  const metadata = JSON.parse(fs.readFileSync(path.join(dir, 'template.json'), 'utf8')) as TemplateMetadata;
  const config = fs.readFileSync(path.join(dir, 'codify.jsonc'), 'utf8');
  const readmePath = path.join(dir, 'README.md');
  const readme = fs.existsSync(readmePath) ? fs.readFileSync(readmePath, 'utf8') : null;
  return { ...ref, dir, metadata, config, readme };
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
export function checkTemplate(t: TemplateFiles, all: readonly TemplateRef[]): string[] {
  const problems: string[] = [];
  const m = t.metadata;

  for (const key of Object.keys(m)) {
    if (!METADATA_KEYS.has(key)) problems.push(`template.json: unknown key "${key}"`);
  }
  if (m.name !== t.name) problems.push(`template.json: name "${m.name}" must be the folder name "${t.name}"`);
  if (!NAME.test(t.name)) problems.push('the folder name must be lowercase letters, numbers, dots and dashes');
  if (!NAME.test(t.profile)) problems.push(`the profile folder "${t.profile}" must be a handle: lowercase letters, numbers, dots and dashes`);
  if (!m.displayName?.trim()) problems.push('template.json: displayName is required');
  if (!m.description?.trim()) problems.push('template.json: description is required');
  else if (m.description.trim().length > 160) problems.push(`template.json: description is ${m.description.trim().length} characters, keep it under 160`);
  if (!VERSION.test(m.version ?? '')) problems.push(`template.json: version "${m.version}" must look like 1.2.0`);
  if (m.tags !== undefined && (!Array.isArray(m.tags) || m.tags.length > 5)) problems.push('template.json: tags must be a list of at most 5');
  if (m.os !== undefined && (!Array.isArray(m.os) || m.os.length === 0 || m.os.some((o) => o !== 'macOS' && o !== 'linux'))) {
    problems.push('template.json: os must be a list of "macOS" and/or "linux"');
  }
  if (m.documentId === undefined) {
    problems.push('template.json: documentId is required. For a new template, generate one with `node -p "crypto.randomUUID()"`: the first sync creates the dashboard document with it');
  } else if (!UUID.test(m.documentId)) {
    problems.push('template.json: documentId must be a document id (uuid)');
  }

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
    // Included templates of the repository's profiles must be here too, so they are synced and reviewed together.
    // Another publisher's templates (@someone/name) and dashboard documents (ids) are left alone.
    if (b.type === 'template' && typeof b.source === 'string' && !UUID.test(b.source)) {
      const included = templateRefOf(b.source);
      const profiles = new Set(all.map((r) => r.profile));
      if (profiles.has(included.profile)
          && !all.some((r) => r.profile === included.profile && r.name === included.name)) {
        problems.push(`codify.jsonc: includes ${b.source}, which has no folder templates/${included.profile}/${included.name}`);
      }
    }
  }

  // Templates are public: the database refuses saved variables and secrets
  if (/\$\{\{\s*(secrets|vars)\./.test(JSON.stringify(blocks))) {
    problems.push('codify.jsonc uses saved secrets or variables (${{ secrets.* }} / ${{ vars.* }}): templates are public, use variable blocks');
  }

  return problems;
}
