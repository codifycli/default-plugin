import { JSONSchema } from '@apidevtools/json-schema-ref-parser';
import { describeResources, findUndescribedFields, SequentialPty, VerbosityLevel } from '@codifycli/plugin-core';
import { ResourceSchema } from '@codifycli/schemas';
import mergeJsonSchemas from 'merge-json-schemas';
import fs from 'node:fs';
import path from 'node:path';
import * as url from 'node:url';

import { MIN_SUPPORTED_CLI_VERSION } from '../src/min-cli-version.js';
import { createResources } from '../src/plugin-resources.js';
import { CATEGORY_NAMES, loadGroups, symmetricAlternatives } from '../src/resources/groups.js';
import { suggestParameters } from '../src/utils/suggest-parameters.js';
import { CORE_SCHEMAS, CORE_TYPES } from './core-schemas.js';

VerbosityLevel.set(3);
const $ = new SequentialPty();

await $.spawn('rm -rf ./dist')
await $.spawn('npm run rollup -- -f es', { interactive: true });

// The resources' settings, read straight from getSettings() (no CLI, IPC or shell). `requires` is kept for every OS, so
// the metadata is the same whatever OS builds.
const resources = createResources();
const descriptions = describeResources('default', resources);
const resourcesByType = new Map(resources.map((r) => [r.getSettings().id, r]));

const schemasMap = new Map<string, JSONSchema>()
const metadataList: Record<string, unknown>[] = [];
for (const { info } of descriptions) {
  const { type } = info;
  schemasMap.set(type, info.schema as JSONSchema);

  // The registry fields (category, keywords, defaultConfig, ...) are flattened into the metadata the deploy uploads
  const { schema: _schema, registry, ...metadataWithoutSchema } = info;
  if (!registry?.category) {
    console.error(`${type} has no category. Set registry.category and registry.keywords in its getSettings().`);
    process.exit(1);
  }

  metadataList.push({ ...metadataWithoutSchema, ...registry });
}

// Groups (folders with a group.json) and alternatives, which are declared on one side and shown on both
const groups = loadGroups();
const descriptionsByType = new Map(descriptions.map((description) => [description.definition.type, description]));
const alternatives = symmetricAlternatives(Object.fromEntries(metadataList.map((m) => [m.type as string, m.alternatives as string[] | undefined])));
for (const metadata of metadataList) {
  const type = metadata.type as string;
  metadata.group = groups.find((group) => group.resources.includes(type))?.id ?? null;
  const { definition, requires } = descriptionsByType.get(type)!;
  // Per OS: { "macOS": ["homebrew"], "linux": ["curl"] }. The registry pages show "Requires homebrew on macOS"
  metadata.requires = requires;
  // Editors show the primary parameters (and the required ones) first, the rest under "More options"
  metadata.primaryParameters = definition?.primaryParameters ?? [];
  // The dashboard's editor asks the connected CLI for these (folders, installed versions), stored completions or not
  metadata.suggestParameters = suggestParameters(resourcesByType.get(type)!);
  metadata.import = definition?.import ?? null;
  metadata.destroy = definition?.destroy ?? null;
  // Virtual resources (node): the resources they can resolve to ("Installs with nvm, fnm or mise")
  metadata.providers = definition?.virtual ? definition.providers ?? [] : null;
  metadata.alternatives = alternatives[type] ?? [];
}

// "How they fit together": the members each member needs (dependencies and requires inside the group)
const groupsOutput = groups.map(({ folder: _folder, ...group }) => ({
  ...group,
  needs: Object.fromEntries(group.resources.map((type) => {
    const description = descriptionsByType.get(type);
    // Required on any OS
    const needed = [...(description?.definition.dependencies ?? []), ...Object.values(description?.requires ?? {}).flat()];
    return [type, group.resources.filter((member) => member !== type && needed.includes(member))];
  })),
}));

// Every field (including nested fields) must be documented. Descriptions are shown in the editor and the docs.
const undescribed = [...schemasMap.entries()]
  .flatMap(([type, schema]) => findUndescribedFields(schema as Record<string, unknown>).map((field) => `${type}: ${field}`));
if (undescribed.length > 0) {
  console.error(`The following schema fields are missing a description. Add a .describe() (after any checks like .min()):\n${undescribed.join('\n')}`);
  process.exit(1);
}

const mergedSchemas = [...schemasMap.entries()].map(([type, schema]) => {
    // const resolvedSchema = await $RefParser.dereference(schema)
    const resourceSchema = JSON.parse(JSON.stringify(ResourceSchema));

    delete resourceSchema.$id;
    delete resourceSchema.$schema;
    delete resourceSchema.title;
    delete resourceSchema.oneOf;
    delete resourceSchema.properties.type;

    // Keep the resource's oneOf (the dashboard shows each alternative as a tab). The merge would combine it with the
    // base properties, so it is put back afterwards.
    const oneOf = schema?.oneOf;
    if (schema) {
      delete schema.$id;
      delete schema.$schema;
      delete schema.title;
      delete schema.oneOf;
    }

    const merged = mergeJsonSchemas([schema ?? {}, resourceSchema, { properties: { type: { const: type, type: 'string' } } }]);
    return oneOf ? { ...merged, oneOf } : merged;
  });


await $.spawn('rm -rf ./dist')
await $.spawn('npm run rollup', { interactive: true }); // re-run rollup without building for es

console.log('Generated JSON Schemas for all resources')

const clashes = mergedSchemas.filter((s) => CORE_TYPES.has(s.properties.type.const));
if (clashes.length > 0) {
  throw new Error(`Resources can't use the type of a core config block: ${clashes.map((s) => s.properties.type.const).join(', ')}`);
}

const codifySchema = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  $id: 'https://www.codifycli.com/codify-schema.json',
  title: 'JSON schema for Codify configuration files',
  type: 'array',
  items: {
    oneOf: [
      ...CORE_SCHEMAS,
      ...mergedSchemas,
    ]
  }
};

const distFolder = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..', 'dist');
const schemaOutputPath = path.resolve(distFolder, 'schemas.json');
fs.writeFileSync(schemaOutputPath, JSON.stringify(codifySchema, null, 2));

console.log('Successfully wrote schema to ./dist/schemas.json')

const metadataOutputPath = path.resolve(distFolder, 'metadata.json');
fs.writeFileSync(metadataOutputPath, JSON.stringify(metadataList, null, 2));
console.log('Successfully wrote metadata to ./dist/metadata.json')

// Categories and groups for the registry (codifycli.com/resources/groups/<id>)
const catalogOutputPath = path.resolve(distFolder, 'catalog.json');
fs.writeFileSync(catalogOutputPath, JSON.stringify({ categories: CATEGORY_NAMES, groups: groupsOutput }, null, 2));
console.log('Successfully wrote categories and groups to ./dist/catalog.json')

const pluginManifestPath = path.resolve(distFolder, 'plugin-manifest.json');
fs.writeFileSync(pluginManifestPath, JSON.stringify({ minSupportedCliVersion: MIN_SUPPORTED_CLI_VERSION ?? null }, null, 2));
console.log('Successfully wrote plugin manifest to ./dist/plugin-manifest.json')


process.exit(0);

