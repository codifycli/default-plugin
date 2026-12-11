import { ExampleConfig, ResourceSettings } from '@codifycli/plugin-core';
import { LinuxDistro, OS, ResourceCategory } from '@codifycli/schemas';

import { VALKEY } from '../redis/redis-family.js';
import { RedisFamilyConfig, RedisFamilyResource, redisFamilySchema, redisFamilySettings } from '../redis/redis-family-resource.js';

export const schema = redisFamilySchema(VALKEY)
  .describe('Installs a Valkey server, the open source fork of Redis that works with the same clients, runs it in the background and sets its port, password and settings like maxmemory.');

export type ValkeyConfig = RedisFamilyConfig;

const defaultConfig: Partial<ValkeyConfig> = {
  autoStart: true,
};

const exampleCache: ExampleConfig = {
  title: 'Valkey as a local cache',
  description: 'Install Valkey capped at 256 MB that evicts the least recently used keys when it is full.',
  configs: [{
    type: 'valkey',
    settings: { maxmemory: '256mb', 'maxmemory-policy': 'allkeys-lru' },
  }],
};

const exampleSecured: ExampleConfig = {
  title: 'Valkey on another port with a password',
  description: 'Run Valkey on port 6380 with a password and append-only persistence, next to tools that expect the default port to be free.',
  configs: [{
    type: 'valkey',
    port: 6380,
    password: '<Replace me here!>',
    settings: { appendonly: true },
  }],
};

export class ValkeyResource extends RedisFamilyResource {
  protected readonly flavor = VALKEY;

  getSettings(): ResourceSettings<ValkeyConfig> {
    return {
      id: 'valkey',
      ...redisFamilySettings(),
      operatingSystems: [OS.Darwin, OS.Linux],
      linuxDistros: [LinuxDistro.DEBIAN_BASED, LinuxDistro.RPM_BASED],
      schema,
      registry: {
        category: ResourceCategory.DATABASES,
        keywords: ['redis', 'cache', 'key-value', 'database', 'valkey-server', 'valkey-cli'],
        homepage: 'https://valkey.io',
        defaultConfig,
        exampleConfigs: {
          example1: exampleCache,
          example2: exampleSecured,
        },
      },
    };
  }
}
