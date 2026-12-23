import { ParameterSetting, z } from '@codifycli/plugin-core';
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

function flagged(parameterSettings: unknown, flag: 'destroyItems' | 'primary'): string[] {
  return Object.entries((parameterSettings ?? {}) as Record<string, ParameterSetting>)
    .filter(([, setting]) => setting?.[flag])
    .map(([name]) => name);
}

/**
 * Resources with optional parameters where none of them is primary: `codify apply <type>` asks nothing more than the
 * required values. A new resource has to be added here on purpose, so it can't leave its users without the prompt by
 * accident.
 */
const NO_PRIMARY_PARAMETERS = new Set([
  'action', 'android-app', 'android-studio', 'app-store-connect-app', 'fastlane-lane', 'firebase-app', 'firebase-auth', 'clion', 'cloudflare-worker', 'cursor', 'docker', 'file', 'git-repositories',
  'git-repository', 'github-cli', 'github-cli-alias', 'github-cli-auth', 'github-cli-ssh-key', 'github-pages', 'goland', 'huggingface-cli-auth',
  'intellij-idea', 'mise-tool', 'netlify-site', 'npm-login', 'onepassword-cli', 'phpstorm', 'pip', 'pip-sync', 'pnpm', 'project-install', 'project-installs',
  'pycharm', 'redis', 'remote-file', 'rider', 'rubymine', 'rustrover', 'ssh-add', 'syncthing', 'tart-vm', 'terraform', 'valkey', 'virtualbox',
  'venv-project', 'vercel-project', 'vscode', 'vscode-extensions', 'wait-for-user', 'webstorm', 'wrangler-auth',
]);

/** The version a version manager uses by default (nvm's global, xcodes' selected) */
const DEFAULT_VERSION_PARAMETERS = new Set(['global', 'selected']);

describe('Primary parameters', () => {
  const settings = createResources().map((resource) => resource.getSettings());

  it.each(settings.filter(({ schema }) => optionalParameters(schema).length > 0))(
    '$id marks its primary parameters',
    ({ id, parameterSettings }) => {
      const primary = flagged(parameterSettings, 'primary');
      if (NO_PRIMARY_PARAMETERS.has(id)) {
        expect(primary, `${id} has primary parameters now: remove it from NO_PRIMARY_PARAMETERS`).toEqual([]);
      } else {
        expect(primary.length, `${id} has optional parameters: mark the ones most people set with primary: true, or add it to NO_PRIMARY_PARAMETERS`).toBeGreaterThan(0);
      }
    },
  );

  it('only lists resources that have optional parameters', () => {
    const withOptional = new Set(settings.filter(({ schema }) => optionalParameters(schema).length > 0).map(({ id }) => id));
    expect([...NO_PRIMARY_PARAMETERS].filter((id) => !withOptional.has(id))).toEqual([]);
  });

  it.each(settings.filter(({ parameterSettings }) => flagged(parameterSettings, 'destroyItems').length > 0))(
    '$id asks for its destroy items on apply',
    ({ id, parameterSettings, schema }) => {
      const asked = [...flagged(parameterSettings, 'primary'), ...(jsonSchema(schema).required ?? [])];
      expect(asked, id).toEqual(expect.arrayContaining(flagged(parameterSettings, 'destroyItems')));
    },
  );

  // Version managers: the version used by default is asked with the versions to install
  it.each(settings.filter(({ parameterSettings }) => flagged(parameterSettings, 'destroyItems').length > 0
    && Object.keys(parameterSettings ?? {}).some((name) => DEFAULT_VERSION_PARAMETERS.has(name))))(
    '$id asks for its default version on apply',
    ({ id, parameterSettings }) => {
      const defaults = Object.keys(parameterSettings ?? {}).filter((name) => DEFAULT_VERSION_PARAMETERS.has(name));
      expect(flagged(parameterSettings, 'primary'), id).toEqual(expect.arrayContaining(defaults));
    },
  );
});
