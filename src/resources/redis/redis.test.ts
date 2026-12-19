import { describe, expect, it } from 'vitest';

import { formatRedisValue, normalizeRedisValue, shapeRedisSettings } from './redis-family-resource.js';
import { REDIS, VALKEY, isRedisError, parseConfigGet, quoteRedisArg, redisInstallation } from './redis-family.js';
import { schema } from './redis.js';

describe('redis helpers', () => {
  it('quotes arguments for redis-cli input', () => {
    expect(quoteRedisArg('p"w')).toBe(String.raw`"p\"w"`);
    expect(quoteRedisArg(String.raw`a\b`)).toBe(String.raw`"a\\b"`);
    expect(quoteRedisArg('a\nb')).toBe(String.raw`"a\nb"`);
  });

  it('spots error replies', () => {
    expect(isRedisError('NOAUTH Authentication required.')).toBe(true);
    expect(isRedisError('OK\nERR Unknown option')).toBe(true);
    expect(isRedisError('PONG')).toBe(false);
  });

  it('reads CONFIG GET output', () => {
    expect(parseConfigGet('maxmemory\n268435456\nappendonly\nno')).toEqual({ appendonly: 'no', maxmemory: '268435456' });
  });

  it('compares values like the server stores them', () => {
    expect(normalizeRedisValue('256mb')).toBe('268435456');
    expect(normalizeRedisValue('1k')).toBe('1000');
    expect(normalizeRedisValue(true)).toBe('yes');
    expect(normalizeRedisValue('allkeys-LRU')).toBe('allkeys-lru');
    expect(formatRedisValue(false)).toBe('no');
    expect(formatRedisValue(100)).toBe('100');
  });

  it('keeps the config value when the server has the same one', () => {
    expect(shapeRedisSettings({ appendonly: 'yes', maxmemory: '268435456' }, { appendonly: true, maxmemory: '512mb', missing: 'x' }))
      .toEqual({ appendonly: true, maxmemory: '268435456' });
  });

  it('knows each layout', () => {
    expect(redisInstallation(REDIS, 'debian').service).toEqual({ systemd: 'redis-server' });
    expect(redisInstallation(VALKEY, 'rpm')).toMatchObject({ cli: '/usr/bin/valkey-cli', service: { systemd: 'valkey' } });
    expect(redisInstallation(VALKEY, 'arch')).toMatchObject({ configFile: '/etc/valkey/valkey.conf', service: { systemd: 'valkey' } });
    expect(redisInstallation(VALKEY, 'brew', '/opt/homebrew')).toMatchObject({ cli: '/opt/homebrew/bin/valkey-cli', service: { brew: 'valkey' } });
  });

  it('rejects settings that have their own parameter', () => {
    expect(schema.safeParse({ settings: { requirepass: 'x' } }).success).toBe(false);
    expect(schema.safeParse({ settings: { 'maxmemory-policy': 'allkeys-lru' } }).success).toBe(true);
  });
});
