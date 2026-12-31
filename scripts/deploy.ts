import * as cp from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import * as url from 'node:url';
import { createRequire } from 'node:module';
import 'dotenv/config'

import { iconProblems, resourceIcons } from '../src/resources/icons.js';
import { CORE_TYPES, latestSchemasWarning } from './core-schemas.js';

const REPOSITORY_URL = 'https://github.com/codifycli/default-plugin/blob/main';
const ROOT_DIR = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const RESOURCES_DIR = path.join(ROOT_DIR, 'src', 'resources');

interface Readme {
  /** Link to the README on GitHub */
  url: string;
  /** The README without its `# <type>` title (the registry pages show the type themselves) */
  body: string;
}

/**
 * Every resource documents itself in a README.md next to its source, titled `# <type>`.
 * Returns type -> the README and its link on GitHub.
 */
function buildReadmeMap(dir: string): Map<string, Readme> {
  const map = new Map<string, Readme>();
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const entryPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      buildReadmeMap(entryPath).forEach((v, k) => map.set(k, v));
    } else if (entry.name === 'README.md') {
      const contents = readFileSync(entryPath, 'utf8');
      const title = contents.match(/^# (\S+)\s*$/m);
      if (!title) {
        throw new Error(`${entryPath} must start with a "# <resource type>" heading.`);
      }

      map.set(title[1], {
        url: `${REPOSITORY_URL}/${path.relative(ROOT_DIR, entryPath).split(path.sep).join('/')}`,
        body: contents.replace(title[0], '').trim(),
      });
    }
  }
  return map;
}

const readmeMap = buildReadmeMap(RESOURCES_DIR);

const require = createRequire(import.meta.url);

/**
 * Runs a shell command and aborts the deploy if it fails.
 *
 * spawnSync does not throw on a non-zero exit, so every step here used to continue after a
 * failure. That let a failed bundle upload still publish a registry row pointing at a bundle
 * that was never uploaded — the CLI then downloaded R2's HTML 404 page as index.js and died
 * with "SyntaxError: Unexpected token '<'".
 */
// Your PATH (nvm, ...) when deploying from your machine. GitHub's runners have no ~/.zshrc (and the Ubuntu ones no zsh).
const HAS_ZSHRC = existsSync(path.join(homedir(), '.zshrc'));
const SOURCE_ZSHRC = HAS_ZSHRC ? 'source ~/.zshrc; ' : '';

function run(cmd: string): void {
  const { status, error } = cp.spawnSync(cmd, { shell: HAS_ZSHRC ? 'zsh' : 'bash', stdio: 'inherit' });

  if (error) {
    throw error;
  }

  if (status !== 0) {
    throw new Error(`Deploy step failed (exit code ${status}): ${cmd}`);
  }
}

// dist/schemas.json gets the core config blocks from the installed @codifycli/schemas. An older version only warns:
// Dependabot keeps it current, and a deploy shouldn't wait for an unrelated schemas release.
const schemasWarning = latestSchemasWarning();
if (schemasWarning) {
  console.warn(process.env.GITHUB_ACTIONS ? `::warning::${schemasWarning}` : `Warning: ${schemasWarning}`);
}

// This should run the build
run(`${SOURCE_ZSHRC}npm run build`);

const PluginManifest: { minSupportedCliVersion: string | null } = require('../dist/plugin-manifest.json');

const version = process.env.npm_package_version;
if (!version) {
  throw new Error('Unable to find version');
}

const isBeta = version.includes('beta');
if (isBeta) {
  console.log('Deploying beta version!')
}

const name = process.env.npm_package_name;
if (!name) {
  throw new Error('Unable to find package name');
}

console.log(`Uploading plugin ${name}, version ${version} to cloudflare!`)

const outputFilePath = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..', 'dist', 'index.js')
run(`${SOURCE_ZSHRC}npx wrangler r2 object put plugins/${name}/${version}/index.js --file=${outputFilePath} --remote`);

const bundleUrl = `https://plugins.codifycli.com/${name}/${version}/index.js`;
console.log(`Verifying ${bundleUrl}`);

// A new object can take a few seconds to be served on the public domain (a 404 from a request made just before the
// upload may still be cached), so retry for up to a minute. The query string skips cached responses.
let bundleCheck = await fetch(`${bundleUrl}?verify=${Date.now()}`, { cache: 'no-store' });
for (let attempt = 1; !bundleCheck.ok && attempt <= 12; attempt++) {
  console.log(`Not reachable yet (HTTP ${bundleCheck.status}), retrying in 5s (${attempt}/12)`);
  await new Promise((resolve) => setTimeout(resolve, 5000));
  bundleCheck = await fetch(`${bundleUrl}?verify=${Date.now()}`, { cache: 'no-store' });
}

if (!bundleCheck.ok) {
  throw new Error(`Uploaded bundle is not reachable at ${bundleUrl} (HTTP ${bundleCheck.status}). Aborting before the registry is updated.`);
}

const uploadedBundle = await bundleCheck.text();
if (!uploadedBundle.startsWith('"use strict"')) {
  throw new Error(`Bundle at ${bundleUrl} is not the expected JavaScript bundle (starts with: ${JSON.stringify(uploadedBundle.slice(0, 40))}). Aborting before the registry is updated.`);
}

console.log(`Bundle verified (${uploadedBundle.length} bytes)`);

// The registry (plugin versions, resources, categories and groups) is in D1, written through the Codify API with the
// template sync key (codify-infrastructure workers/api, /v1/registry/plugins)
const apiUrl = process.env.CODIFY_API_URL || 'https://api.codifycli.com';
const apiKey = process.env.TEMPLATE_SYNC_API_KEY;
if (!apiKey) {
  throw new Error('TEMPLATE_SYNC_API_KEY must be set to update the registry (codify-infrastructure/scripts/deploy-secrets)');
}

const channel = isBeta ? 'beta' : 'stable';
const pluginName = 'default';

async function registryPut(route: string, body: unknown): Promise<unknown> {
  const response = await fetch(`${apiUrl}/v1/registry/plugins/${pluginName}/${route}?channel=${channel}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`PUT /v1/registry/plugins/${pluginName}/${route}: HTTP ${response.status} ${await response.text()}`);
  }

  return response.status === 204 ? null : response.json();
}

const CodifySchema = require('../dist/schemas.json');

console.log('Adding the plugin version');
await registryPut(`versions/${version}`, {
  bundleUrl: `https://plugins.codifycli.com/${name}/${version}/index.js`,
  minCliVersion: PluginManifest.minSupportedCliVersion,
  jsonSchema: CodifySchema,
  // The latest version pointer only follows stable releases
  latest: !isBeta,
});

const iconUrls = await uploadIcons();
await uploadResources(isBeta, iconUrls);

if (isBeta) {
  // Generate embeddings for prerelease resources so the AI agent can find them via semantic search
  console.log('Triggering vector reindex for prerelease resources...')
  const reindexKey = process.env.REINDEX_API_KEY
  if (!reindexKey) {
    console.warn('REINDEX_API_KEY not set — skipping prerelease reindex')
  } else {
    const res = await fetch('https://api.codifycli.com/v1/embeddings/reindex', {
      method: 'POST',
      headers: { Authorization: `Bearer ${reindexKey}` },
    })
    if (!res.ok) {
      console.error(`Prerelease reindex failed: ${res.status} ${await res.text()}`)
    } else {
      const body = await res.json() as { resources_processed: number; templates_processed: number }
      console.log(`Prerelease reindex complete — resources: ${body.resources_processed}`)
    }
  }
}

if (!isBeta) {
  // Trigger vector reindex so search embeddings reflect the latest resources
  console.log('Triggering vector reindex...')
  const reindexKey = process.env.REINDEX_API_KEY
  if (!reindexKey) {
    console.warn('REINDEX_API_KEY not set — skipping reindex')
  } else {
    const res = await fetch('https://api.codifycli.com/v1/embeddings/reindex', {
      method: 'POST',
      headers: { Authorization: `Bearer ${reindexKey}` },
    })
    if (!res.ok) {
      console.error(`Reindex failed: ${res.status} ${await res.text()}`)
    } else {
      const body = await res.json() as { resources_processed: number; templates_processed: number }
      console.log(`Reindex complete — resources: ${body.resources_processed}, templates: ${body.templates_processed}`)
    }
  }
}

/**
 * Uploads each resource's icon.svg (src/resources/icons.ts) to plugins.codifycli.com/<name>/icons/<hash>.svg and
 * returns type -> URL. Named by content, so a URL never changes what it shows and icons already there are skipped.
 */
async function uploadIcons(): Promise<Map<string, string>> {
  const icons = resourceIcons();
  const urls = new Map<string, string>();
  const uploaded = new Set<string>();

  for (const [type, icon] of icons) {
    const problems = iconProblems(icon.svg);
    if (problems.length > 0) {
      throw new Error(`src/resources/${icon.file} (${type}) ${problems.join(', ')}`);
    }

    const iconUrl = `https://plugins.codifycli.com/${name}/icons/${icon.hash}.svg`;
    urls.set(type, iconUrl);
    if (uploaded.has(icon.hash)) {
      continue;
    }

    uploaded.add(icon.hash);
    const existing = await fetch(iconUrl, { method: 'HEAD' }).catch(() => null);
    if (existing?.ok) {
      continue;
    }

    console.log(`Uploading icon ${icon.file}`);
    run(`${SOURCE_ZSHRC}npx wrangler r2 object put plugins/${name}/icons/${icon.hash}.svg --file=${path.join(RESOURCES_DIR, icon.file)} --content-type=image/svg+xml --cache-control="public, max-age=31536000, immutable" --remote`);
  }

  console.log(`${urls.size} resources have an icon (${uploaded.size} files)`);
  return urls;
}

// Completions are not refreshed here: the Completions workflow (.github/workflows/completions.yml) regenerates
// them daily, and can be run by hand from the Actions tab.

async function uploadResources(prerelease: boolean, iconUrls: Map<string, string>) {
  const Metadata: Array<Record<string, any>> = require('../dist/metadata.json');
  const Catalog: { categories: Record<string, string>; groups: Array<Record<string, any>> } = require('../dist/catalog.json');

  // `requires` per OS ({ "macOS": ["homebrew"], "linux": ["curl"] }), which the registry pages show. scripts/build.ts
  // collects it with describeResources(), so an empty one everywhere means the metadata is stale or broken.
  if (!Metadata.some((m) => Object.keys(m.requires ?? {}).length > 0)) {
    throw new Error('dist/metadata.json has no `requires`: build the plugin with npm run build before deploying.');
  }

  const metadataByType = new Map(Metadata.map((m) => [m.type, m]));

  // The core config blocks are in schemas.json for editors, but their registry rows (README, examples) are uploaded
  // by the CLI's `npm run upload:core-resources`
  const resources = CodifySchema.items.oneOf.filter((r: any) => !CORE_TYPES.has(r.properties.type.const));

  const knownTypes = new Set<string>(resources.map((r: any) => r.properties.type.const));
  const undocumented = [...knownTypes].filter((type) => !readmeMap.has(type));
  const unknownReadmes = [...readmeMap.keys()].filter((type) => !knownTypes.has(type));
  if (undocumented.length > 0 || unknownReadmes.length > 0) {
    throw new Error(`Every resource needs a README.md titled "# <type>" next to its source. Missing: ${undocumented.join(', ') || 'none'}. Unknown titles: ${unknownReadmes.join(', ') || 'none'}.`);
  }

  const rows = resources.map((resource: any) => {
    const type = resource.properties.type.const;
    const metadata = metadataByType.get(type);

    const sensitiveParams: string[] = metadata?.sensitiveParameters ?? [];
    const allSensitive = sensitiveParams.includes('*');

    const parameters = Object.entries(resource.properties)
      .filter(([k]) => k !== 'type')
      .map(([key, property]) => ({
        type: (property as any).type,
        name: key,
        schema: property,
        is_sensitive: allSensitive || sensitiveParams.includes(key),
      }));

    return {
      type,
      parameters,
      schema: JSON.stringify(resource),
      documentation_url: readmeMap.get(type)?.url ?? null,
      readme: readmeMap.get(type)?.body ?? null,
      // Shown by the MCP/agent and embedded for semantic search (search_resources)
      description: resource.description ?? null,
      allow_multiple: metadata?.allowMultiple ?? false,
      os: metadata?.operatingSystems ?? [],
      default_config: metadata?.defaultConfig ? JSON.stringify(metadata.defaultConfig) : null,
      example_config_1: metadata?.exampleConfigs?.example1 ? JSON.stringify(metadata.exampleConfigs.example1) : null,
      example_config_2: metadata?.exampleConfigs?.example2 ? JSON.stringify(metadata.exampleConfigs.example2) : null,
      // Registry pages (codifycli.com/resources and the dashboard)
      category: metadata?.category ?? null,
      keywords: metadata?.keywords ?? [],
      homepage: metadata?.homepage ?? null,
      // The tool's logo (icon.svg next to the README); the pages show letters without one
      icon_url: iconUrls.get(type) ?? null,
      alternatives: metadata?.alternatives ?? [],
      group_slug: metadata?.group ?? null,
      requires: metadata?.requires ?? {},
      dependencies: metadata?.dependencies ?? [],
      // Editors show these (and the required parameters) first and the other optional ones under "More options"
      primary_parameters: metadata?.primaryParameters ?? [],
      // Parameters with suggestions from the user's machine: the editor asks the connected CLI for them
      suggest_parameters: metadata?.suggestParameters ?? [],
    };
  });

  console.log(`Adding ${rows.length} resources (prerelease=${prerelease})`);
  const written = await registryPut('resources', { resources: rows }) as { resources: number; parameters: number };
  console.log(`Wrote ${written.resources} resources and ${written.parameters} parameters`);

  await uploadCategoriesAndGroups(Catalog, prerelease);
}

/** Category names and resource groups for the registry pages (dist/catalog.json, written by the build) */
async function uploadCategoriesAndGroups(
  catalog: { categories: Record<string, string>; groups: Array<Record<string, any>> },
  prerelease: boolean,
) {
  // Categories that were renamed or removed (ex: macos-system) and groups removed from the plugin are deleted, so the
  // registry pages don't list an empty heading
  console.log(`Updating resource categories and ${catalog.groups.length} resource groups (prerelease=${prerelease})`);
  await registryPut('catalog', {
    categories: catalog.categories,
    groups: catalog.groups.map((group) => ({
      slug: group.id,
      name: group.name,
      homepage: group.homepage ?? null,
      description: group.description,
      how_it_fits: group.howItFits,
      resources: group.resources,
      needs: group.needs,
    })),
  });
}
