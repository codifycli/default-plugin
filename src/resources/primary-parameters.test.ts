import { z } from '@codifycli/plugin-core';
import { describe, expect, it } from 'vitest';

import { createResources } from '../plugin-resources.js';

type JsonSchema = { properties?: Record<string, unknown>; required?: string[] };

function jsonSchema(schema: unknown): JsonSchema {
  if (!schema) {
    return {};
  }

  return (typeof schema === 'object' && '_zod' in schema)
    ? z.toJSONSchema(schema as z.ZodType) as JsonSchema
    : schema as JsonSchema;
}

function optionalParameters(schema: unknown): string[] {
  const { properties = {}, required = [] } = jsonSchema(schema);
  return Object.keys(properties).filter((key) => !required.includes(key));
}

describe('Primary parameters', () => {
  const settings = createResources().map((resource) => resource.getSettings());

  // `codify apply <type>` asks for the primary parameters. Every resource decides which ones they are, `[]` for none,
  // so a new resource can't leave its users without the prompt by accident.
  it.each(settings.filter(({ schema }) => optionalParameters(schema).length > 0))(
    '$id declares primaryParameters',
    ({ id, primaryParameters }) => {
      expect(primaryParameters, `${id} has optional parameters: set primaryParameters (use [] for none)`).toBeDefined();
    },
  );

  it.each(settings.filter(({ importAndDestroy }) => importAndDestroy?.destroyItemParameters?.length))(
    '$id lists its destroy items as primary parameters',
    ({ id, importAndDestroy, primaryParameters }) => {
      expect(primaryParameters ?? [], id).toEqual(expect.arrayContaining(importAndDestroy!.destroyItemParameters!));
    },
  );
});
