import { ExampleConfig, ResourceSettings } from '@codifycli/plugin-core';
import { LinuxDistro, OS, ResourceCategory } from '@codifycli/schemas';

import { REDIS } from './redis-family.js';
import { RedisFamilyConfig, RedisFamilyResource, redisFamilySchema, redisFamilySettings } from './redis-family-resource.js';

export const schema = redisFamilySchema(REDIS)
  .describe('Installs a Redis server, the in-memory key-value store used for caches, queues and sessions, runs it in the background and sets its port, password and settings like maxmemory.');

export type RedisConfig = RedisFamilyConfig;

const defaultConfig: Partial<RedisConfig> = {
  autoStart: true,
};

const exampleCache: ExampleConfig = {
  title: 'Redis as a local cache',
  description: 'Install Redis capped at 256 MB that evicts the least recently used keys when it is full, like a production cache.',
  configs: [{
    type: 'redis',
    settings: { maxmemory: '256mb', 'maxmemory-policy': 'allkeys-lru' },
  }],
};

const exampleQueue: ExampleConfig = {
  title: 'Redis with a password for job queues',
  description: 'Install Redis with a password and append-only persistence, so queued jobs (Sidekiq, BullMQ, Celery) survive a restart.',
  configs: [{
    type: 'redis',
    password: '<Replace me here!>',
    settings: { appendonly: true },
  }],
};

export class RedisResource extends RedisFamilyResource {
  protected readonly flavor = REDIS;

  getSettings(): ResourceSettings<RedisConfig> {
    return {
      id: 'redis',
      ...redisFamilySettings(),
      operatingSystems: [OS.Darwin, OS.Linux],
      linuxDistros: [LinuxDistro.DEBIAN_BASED, LinuxDistro.RPM_BASED],
      schema,
      registry: {
        category: ResourceCategory.DATABASES,
        keywords: ['cache', 'key-value', 'database', 'queue', 'redis-server', 'redis-cli'],
        homepage: 'https://redis.io',
        alternatives: ['valkey'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleCache,
          example2: exampleQueue,
        },
      },
    };
  }
}
