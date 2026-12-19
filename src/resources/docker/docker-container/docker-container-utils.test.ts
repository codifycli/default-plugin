import { describe, expect, it } from 'vitest';

import { isInDockerGroup } from '../docker-access.js';
import {
  CONTAINER_NAME_REGEX,
  PORT_REGEX,
  VOLUME_REGEX,
  buildEnvFile,
  buildRunCommand,
  configFromInspect,
  envListToRecord,
  normalizeImage,
  normalizePort,
  normalizeVolume,
  portsFromBindings,
  tildifyVolume,
  wrapDockerCommand,
} from './docker-container-utils.js';

const HOME = '/home/dev';

describe('normalizeImage', () => {
  it('adds latest and drops the default registry', () => {
    expect(normalizeImage('postgres')).toBe('postgres:latest');
    expect(normalizeImage('docker.io/library/postgres:16')).toBe('postgres:16');
    expect(normalizeImage('library/redis:7')).toBe('redis:7');
  });

  it('keeps other registries, ports and digests', () => {
    expect(normalizeImage('ghcr.io/owner/app:1.2')).toBe('ghcr.io/owner/app:1.2');
    expect(normalizeImage('localhost:5000/app')).toBe('localhost:5000/app:latest');
    expect(normalizeImage('postgres@sha256:abc')).toBe('postgres@sha256:abc');
  });
});

describe('ports', () => {
  it('normalizes what users write', () => {
    expect(normalizePort('5432:5432')).toBe('5432:5432');
    expect(normalizePort('5432:5432/tcp')).toBe('5432:5432');
    expect(normalizePort('0.0.0.0:8080:80')).toBe('8080:80');
    expect(normalizePort('127.0.0.1:8080:80')).toBe('127.0.0.1:8080:80');
    expect(normalizePort('53:53/udp')).toBe('53:53/udp');
    expect(normalizePort('80')).toBe('80');
    expect(normalizePort('[::1]:8080:80')).toBe('[::1]:8080:80');
  });

  it('reads PortBindings', () => {
    expect(portsFromBindings({
      '5432/tcp': [{ HostIp: '', HostPort: '5432' }],
      '53/udp': [{ HostIp: '127.0.0.1', HostPort: '5353' }],
      '80/tcp': [{ HostIp: '', HostPort: '' }],
    })).toEqual(['5432:5432', '127.0.0.1:5353:53/udp', '80']);
    expect(portsFromBindings(null)).toEqual([]);
  });

  it('validates', () => {
    for (const port of ['5432:5432', '127.0.0.1:8080:80', '53:53/udp', '80', '[::1]:8080:80']) {
      expect(PORT_REGEX.test(port), port).toBe(true);
    }

    for (const port of ['abc', '80:80/foo', '1:2:3:4', '80; rm -rf /']) {
      expect(PORT_REGEX.test(port), port).toBe(false);
    }
  });
});

describe('volumes', () => {
  it('expands ~ and drops :rw', () => {
    expect(normalizeVolume('~/code:/work', HOME)).toBe('/home/dev/code:/work');
    expect(normalizeVolume('pgdata:/var/lib/postgresql/data:rw', HOME)).toBe('pgdata:/var/lib/postgresql/data');
    expect(normalizeVolume('/tmp:/tmp:ro', HOME)).toBe('/tmp:/tmp:ro');
  });

  it('writes home paths with ~', () => {
    expect(tildifyVolume('/home/dev/code:/work', HOME)).toBe('~/code:/work');
    expect(tildifyVolume('/home/developer:/work', HOME)).toBe('/home/developer:/work');
  });

  it('validates', () => {
    for (const volume of ['pgdata:/data', '~/code:/work:ro', '/srv/x:/x', 'my_vol.1:/data']) {
      expect(VOLUME_REGEX.test(volume), volume).toBe(true);
    }

    for (const volume of ['./code:/work', 'pgdata', 'pgdata:relative', 'a:/b:RO']) {
      expect(VOLUME_REGEX.test(volume), volume).toBe(false);
    }
  });
});

describe('env', () => {
  it('splits on the first =', () => {
    expect(envListToRecord(['A=1', 'B=x=y', 'C='])).toEqual({ A: '1', B: 'x=y', C: '' });
  });

  it('writes an env file and refuses line breaks', () => {
    expect(buildEnvFile({ A: '1', B: 'has spaces "and quotes"' })).toBe('A=1\nB=has spaces "and quotes"\n');
    expect(() => buildEnvFile({ A: 'x\ny' })).toThrow();
    expect(() => buildEnvFile({ 'A-B': 'x' })).toThrow();
  });
});

describe('container names', () => {
  it('follows Docker\'s rule', () => {
    expect(CONTAINER_NAME_REGEX.test('dev-postgres')).toBe(true);
    expect(CONTAINER_NAME_REGEX.test('-postgres')).toBe(false);
    expect(CONTAINER_NAME_REGEX.test('a b')).toBe(false);
  });
});

describe('configFromInspect', () => {
  it('reads a container and leaves out what the image sets', () => {
    const config = configFromInspect({
      Config: {
        Cmd: ['postgres'],
        Env: ['POSTGRES_PASSWORD=secret', 'PATH=/usr/bin', 'PG_MAJOR=16'],
        Image: 'postgres:16',
      },
      HostConfig: {
        Binds: ['pgdata:/var/lib/postgresql/data', '/home/dev/init:/docker-entrypoint-initdb.d:ro'],
        NetworkMode: 'bridge',
        PortBindings: { '5432/tcp': [{ HostIp: '', HostPort: '5432' }] },
        RestartPolicy: { Name: 'unless-stopped' },
      },
      Name: '/dev-postgres',
    }, {
      Config: { Cmd: ['postgres'], Env: ['PATH=/usr/bin', 'PG_MAJOR=16'] },
    }, HOME);

    expect(config).toEqual({
      containerName: 'dev-postgres',
      env: { POSTGRES_PASSWORD: 'secret' },
      image: 'postgres:16',
      ports: ['5432:5432'],
      restart: 'unless-stopped',
      volumes: ['pgdata:/var/lib/postgresql/data', '~/init:/docker-entrypoint-initdb.d:ro'],
    });
  });

  it('keeps a custom command and network, and reads no restart policy as no', () => {
    const config = configFromInspect({
      Config: { Cmd: ['redis-server', '--appendonly', 'yes'], Image: 'redis:7' },
      HostConfig: { NetworkMode: 'dev', RestartPolicy: { Name: '' } },
      Name: '/dev-redis',
    }, { Config: { Cmd: ['redis-server'] } }, HOME);

    expect(config).toEqual({
      command: ['redis-server', '--appendonly', 'yes'],
      containerName: 'dev-redis',
      image: 'redis:7',
      network: 'dev',
      restart: 'no',
    });
  });
});

describe('buildRunCommand', () => {
  it('quotes every value and labels the container', () => {
    expect(buildRunCommand({
      command: ['redis-server', '--appendonly', 'yes'],
      containerName: 'dev-redis',
      image: 'redis:7',
      network: 'dev',
      ports: ['127.0.0.1:6379:6379'],
      volumes: ['~/redis:/data'],
    }, '/tmp/x/env', HOME)).toBe(
      'docker run --detach --name \'dev-redis\' --label \'codify.managed=true\' --restart \'unless-stopped\' '
      + '--publish \'127.0.0.1:6379:6379\' --volume \'/home/dev/redis:/data\' --env-file \'/tmp/x/env\' '
      + '--network \'dev\' \'redis:7\' \'redis-server\' \'--appendonly\' \'yes\''
    );
  });
});

describe('docker access', () => {
  it('wraps commands with sg for the group access only', () => {
    expect(wrapDockerCommand('docker ps', 'direct')).toBe('docker ps');
    expect(wrapDockerCommand('docker ps', 'root')).toBe('docker ps');
    expect(wrapDockerCommand('docker ps --format "{{.Names}}"', 'group')).toBe('sg docker -c \'docker ps --format "{{.Names}}"\'');
  });

  it('reads group members from getent', () => {
    expect(isInDockerGroup('docker:x:999:alice,bob\n', 'bob')).toBe(true);
    expect(isInDockerGroup('docker:x:999:alice,bobby', 'bob')).toBe(false);
    expect(isInDockerGroup('docker:x:999:', 'bob')).toBe(false);
  });
});
