import { JSONSchema } from '@apidevtools/json-schema-ref-parser';
import { createRequire } from 'node:module';
import { Ajv } from 'ajv';
import { findUndescribedFields, VerbosityLevel } from '@codifycli/plugin-core';
import { SequentialPty } from '@codifycli/plugin-core';
import { IpcMessage, IpcMessageSchema, MessageStatus, ResourceSchema } from '@codifycli/schemas';
import mergeJsonSchemas from 'merge-json-schemas';
import { ChildProcess, fork } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import * as url from 'node:url';

import { CATEGORIES, GROUPS, RESOURCE_CATALOG, groupOf } from '../src/resources/catalog.js';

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
    execArgv: ['--import', 'tsx/esm'],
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

  const { schema: _schema, ...metadataWithoutSchema } = resourceInfo;
  const catalog = RESOURCE_CATALOG[type];
  if (!catalog) {
    console.error(`${type} is missing from src/resources/catalog.ts. Give it a category and keywords.`);
    plugin.kill(9);
    process.exit(1);
  }

  metadataList.push({
    ...metadataWithoutSchema,
    category: catalog.category,
    group: groupOf(type) ?? null,
    keywords: catalog.keywords,
  });
}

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

    if (schema) {
      delete schema.$id;
      delete schema.$schema;
      delete schema.title;
      delete schema.oneOf;
    }

    return mergeJsonSchemas([schema ?? {}, resourceSchema, { properties: { type: { const: type, type: 'string' } } }]);
  });


await $.spawn('rm -rf ./dist')
await $.spawn('npm run rollup', { interactive: true }); // re-run rollup without building for es

console.log('Generated JSON Schemas for all resources')

const require = createRequire(import.meta.url);
const rawSchema = require('./raw-codify-schema.json');

const codifySchema = {
  ...rawSchema,
  items: {
    oneOf: [
      ...rawSchema.items.oneOf,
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
fs.writeFileSync(catalogOutputPath, JSON.stringify({ categories: CATEGORIES, groups: GROUPS }, null, 2));
console.log('Successfully wrote categories and groups to ./dist/catalog.json')

const pluginManifestPath = path.resolve(distFolder, 'plugin-manifest.json');
fs.writeFileSync(pluginManifestPath, JSON.stringify({ minSupportedCliVersion: minSupportedCliVersion ?? null }, null, 2));
console.log('Successfully wrote plugin manifest to ./dist/plugin-manifest.json')


plugin.kill(9);
process.exit(0);

