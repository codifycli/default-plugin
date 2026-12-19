import { describe, expect, it } from 'vitest';
import { ZodType } from 'zod';

import { createResources } from '../plugin-resources.js';

// Fields every config accepts that are handled by the CLI, not by the resource schema.
const CORE_FIELDS = new Set(['type', 'name', 'dependsOn', 'os', 'distro', 'when']);

// PluginTester checks the examples at the start of every integration test, so one bad example fails every test of
// every resource that shows it. This runs the schema checks without touching the system.
describe('Example configs', () => {
  const schemas = new Map(createResources()
    .map((resource) => resource.getSettings())
    .map(({ id, schema }) => [id, schema]));

  const examples = createResources()
    .map((resource) => resource.getSettings())
    .flatMap(({ id, registry }) => Object.entries(registry?.exampleConfigs ?? {}).flatMap(([key, example]) =>
      (example?.configs ?? []).map((config, idx) => ({
        config: config as Record<string, unknown>,
        label: `${id} exampleConfigs.${key}[${idx}] (${String(config.type)})`,
      }))))
    // Examples can include resources of other plugins: only this plugin's schemas can be checked here
    .filter(({ config }) => schemas.get(config.type as string) instanceof ZodType);

  it('finds examples to check', () => {
    expect(examples.length).toBeGreaterThan(0);
  });

  it.each(examples)('$label matches its schema', ({ config, label }) => {
    const schema = schemas.get(config.type as string) as ZodType;
    const parameters = Object.fromEntries(Object.entries(config).filter(([key]) => !CORE_FIELDS.has(key)));

    const result = schema.safeParse(parameters);
    expect(result.success, `${label}: ${JSON.stringify(result.error?.issues)}`).toBe(true);
  });
});
