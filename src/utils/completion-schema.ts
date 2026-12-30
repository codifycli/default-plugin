import { Resource, z } from '@codifycli/plugin-core';

export interface JsonSchemaNode {
  $ref?: string;
  allOf?: JsonSchemaNode[];
  anyOf?: JsonSchemaNode[];
  const?: unknown;
  enum?: unknown[];
  items?: JsonSchemaNode;
  oneOf?: JsonSchemaNode[];
  pattern?: string;
  properties?: Record<string, JsonSchemaNode>;
  type?: string | string[];
}

/** The JSON schema of a resource, as the editor gets it. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any resource
export function resourceJsonSchema(resource: Resource<any>): JsonSchemaNode {
  const { schema } = resource.getSettings();
  if (!schema) {
    return {};
  }

  return ('_zod' in schema ? z.toJSONSchema(schema as z.ZodType, { io: 'input' }) : schema) as JsonSchemaNode;
}

/**
 * The schema of the parameter a completion is for (`$.environments[*].packages`), or null when the path doesn't exist.
 * Follows only properties and items, like the dashboard's editor (traverseSchemaByJsonPath): a completion for a field
 * inside an anyOf would never be shown.
 */
export function schemaAtPath(schema: JsonSchemaNode, parameterPath: string): JsonSchemaNode | null {
  let node: JsonSchemaNode | undefined = schema;
  for (const segment of parameterPath.replace(/^\$\./, '').split('.')) {
    const isArray = segment.endsWith('[*]');
    node = node?.properties?.[isArray ? segment.slice(0, -3) : segment];
    if (isArray) {
      node = node?.items;
    }
  }

  return node ?? null;
}

/**
 * Whether the stored list of a parameter without a completion script can go. Not while the released resource still has
 * the parameter and this code doesn't: it was renamed or removed here, and people use it until the next release.
 */
export function isLeftoverCompletion(parameterPath: string, current: JsonSchemaNode, released: JsonSchemaNode): boolean {
  return schemaAtPath(current, parameterPath) !== null || schemaAtPath(released, parameterPath) === null;
}

/** The strings a parameter takes: its own schema, the items of a list, or the string options of a union. */
function stringSchemas(node: JsonSchemaNode): JsonSchemaNode[] {
  if (node.type === 'array') {
    return node.items ? stringSchemas(node.items) : [];
  }

  const options = node.anyOf ?? node.oneOf;
  if (options) {
    return options.filter((option) => option.type !== 'array').flatMap((option) => stringSchemas(option));
  }

  return node.type === 'string' ? [node] : [];
}

/** Whether the editor can put a suggestion in the parameter (a text field or a list of them, not a number or object). */
export function takesSuggestions(node: JsonSchemaNode): boolean {
  return stringSchemas(node).length > 0;
}

/** The values that break the parameter's pattern or allowed values: picking one would fail validation. */
export function invalidSuggestions(node: JsonSchemaNode, values: string[]): string[] {
  const options = stringSchemas(node).map(({ enum: allowed, pattern }) => ({
    allowed,
    pattern: pattern ? toRegExp(pattern) : undefined,
  }));

  return values.filter((value) => !options.some(({ allowed, pattern }) =>
    (!allowed || allowed.includes(value)) && (!pattern || pattern.test(value))));
}

function toRegExp(pattern: string): RegExp {
  try {
    return new RegExp(pattern, 'u');
  } catch {
    return new RegExp(pattern);
  }
}

