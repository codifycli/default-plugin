import { JSONSchema } from '@apidevtools/json-schema-ref-parser';
import { Ajv } from 'ajv';
import { findUndescribedFields, VerbosityLevel } from '@codifycli/plugin-core';
import { SequentialPty } from '@codifycli/plugin-core';
import { IpcMessage, IpcMessageSchema, MessageStatus, ResourceDefinition, ResourceSchema } from '@codifycli/schemas';
import mergeJsonSchemas from 'merge-json-schemas';
import { ChildProcess, fork } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import * as url from 'node:url';

import { CATEGORY_NAMES, loadGroups, symmetricAlternatives } from '../src/resources/groups.js';
import { CORE_SCHEMAS, CORE_TYPES } from './core-schemas.js';

const ajv = new Ajv({
  strict: true
});
const ipcMessageValidator = ajv.compile(IpcMessageSchema);

function sendMessageAndAwaitResponse(process: ChildProcess, message: IpcMessage): Promise<any> {
  return new Promise((resolve, reject) => {
    process.on('message', (response: IpcMessage) => {
      if (!ipcMessageValidator(response)) {
        throw new Error(`Invalid message from plugin. ${JSON.stringify(message, null, 2)}`);
      }

      // Wait for the message response. Other messages such as sudoRequest may be sent before the response returns
      if (response.cmd === message.cmd + '_Response') {
        if (response.status === MessageStatus.SUCCESS) {
          resolve(response.data)
        } else {
          reject(new Error(String(response.data)))
        }
      }
    });

    // Send message last to ensure listeners are all registered
    process.send(message);
  });
}

VerbosityLevel.set(3);
const $ = new SequentialPty();

await $.spawn('rm -rf ./dist')
await $.spawn('npm run rollup -- -f es', { interactive: true });

const plugin = fork(
  './dist/index.js',
  [],
  {
    // Use default true to test plugins in secure mode (un-able to request sudo directly)
    detached: true,
    env: { ...process.env },
    // As on macOS, whatever OS builds (scripts/as-macos.mjs): the registry shows `requires` and dependencies as they are
    // on macOS, so deploys can run on Linux
    execArgv: ['--import', 'tsx/esm', '--import', './scripts/as-macos.mjs'],
  },
)

const initializeResult = await sendMessageAndAwaitResponse(plugin, {
  cmd: 'initialize',
  data: {}
})

const { resourceDefinitions, minSupportedCliVersion } = initializeResult;
const resourceTypes = resourceDefinitions.map((i) => i.type);

const schemasMap = new Map<string, JSONSchema>()
const metadataList: Record<string, unknown>[] = [];
for (const type of resourceTypes) {
  const resourceInfo = await sendMessageAndAwaitResponse(plugin, {
    cmd: 'getResourceInfo',
    data: { type }
  })

  schemasMap.set(type, resourceInfo.schema);

  // The registry fields (category, keywords, defaultConfig, ...) are flattened into the metadata the deploy uploads
  const { schema: _schema, registry, ...metadataWithoutSchema } = resourceInfo;
  if (!registry?.category) {
    console.error(`${type} has no category. Set registry.category and registry.keywords in its getSettings().`);
    plugin.kill(9);
    process.exit(1);
  }

  metadataList.push({ ...metadataWithoutSchema, ...registry });
}

// Groups (folders with a group.json) and alternatives, which are declared on one side and shown on both
const groups = loadGroups();
const alternatives = symmetricAlternatives(Object.fromEntries(metadataList.map((m) => [m.type as string, m.alternatives as string[] | undefined])));
for (const metadata of metadataList) {
  const type = metadata.type as string;
  metadata.group = groups.find((group) => group.resources.includes(type))?.id ?? null;
  // homebrew / xcode-tools (requiresOnMacOS): the plugin process sees macOS on any OS (scripts/as-macos.mjs)
  const definition = resourceDefinitions.find((definition: ResourceDefinition) => definition.type === type);
  metadata.requires = definition?.requires ?? [];
  // Editors show the primary parameters (and the required ones) first, the rest under "More options"
  metadata.primaryParameters = definition?.primaryParameters ?? [];
  metadata.import = definition?.import ?? null;
  metadata.destroy = definition?.destroy ?? null;
  metadata.alternatives = alternatives[type] ?? [];
}

// "How they fit together": the members each member needs (dependencies and requires inside the group)
const definitionsByType = new Map<string, ResourceDefinition>(resourceDefinitions.map((definition: ResourceDefinition) => [definition.type, definition]));
const groupsOutput = groups.map(({ folder: _folder, ...group }) => ({
  ...group,
  needs: Object.fromEntries(group.resources.map((type) => {
    const definition = definitionsByType.get(type);
    const needed = [...(definition?.dependencies ?? []), ...(definition?.requires ?? [])];
    return [type, group.resources.filter((member) => member !== type && needed.includes(member))];
  })),
}));

// Every field (including nested fields) must be documented. Descriptions are shown in the editor and the docs.
const undescribed = [...schemasMap.entries()]
  .flatMap(([type, schema]) => findUndescribedFields(schema as Record<string, unknown>).map((field) => `${type}: ${field}`));
if (undescribed.length > 0) {
  console.error(`The following schema fields are missing a description. Add a .describe() (after any checks like .min()):\n${undescribed.join('\n')}`);
  plugin.kill(9);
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
fs.writeFileSync(pluginManifestPath, JSON.stringify({ minSupportedCliVersion: minSupportedCliVersion ?? null }, null, 2));
console.log('Successfully wrote plugin manifest to ./dist/plugin-manifest.json')


plugin.kill(9);
process.exit(0);

