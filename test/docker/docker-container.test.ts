import { describe, expect, it } from 'vitest';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { SpawnStatus } from '@codifycli/plugin-core';

// Run as a user in the docker group (or right after the docker test, which adds the user), on a machine with Docker
describe('Test docker-container', async () => {
  const pluginPath = path.resolve('./src/index.ts');

  // sg reaches the daemon when the user was added to the docker group in this login session
  const docker = (command: string) => testSpawn(`docker info >/dev/null 2>&1 && ${command} || sg docker -c ${JSON.stringify(command)}`);

  it('Runs, recreates and removes a container', { timeout: 600000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      { type: 'docker' },
      {
        type: 'docker-container',
        containerName: 'codify-test-redis',
        image: 'redis:7',
        ports: ['127.0.0.1:16379:6379'],
        env: { CODIFY_TEST: 'one' },
        volumes: ['codify-test-redis:/data'],
      },
    ], {
      validateApply: async () => {
        const running = await docker('docker container inspect --format "{{.State.Running}} {{.HostConfig.RestartPolicy.Name}}" codify-test-redis');
        expect(running.status).toBe(SpawnStatus.SUCCESS);
        expect(running.data.trim()).toBe('true unless-stopped');

        const env = await docker('docker exec codify-test-redis printenv CODIFY_TEST');
        expect(env.data.trim()).toBe('one');

        const label = await docker('docker container inspect --format "{{index .Config.Labels \\"codify.managed\\"}}" codify-test-redis');
        expect(label.data.trim()).toBe('true');
      },
      testModify: {
        modifiedConfigs: [
          { type: 'docker' },
          {
            type: 'docker-container',
            containerName: 'codify-test-redis',
            image: 'redis:7',
            ports: ['127.0.0.1:16380:6379'],
            env: { CODIFY_TEST: 'two' },
            volumes: ['codify-test-redis:/data'],
            restart: 'always',
            command: ['redis-server', '--appendonly', 'yes'],
          },
        ],
        validateModify: async () => {
          const inspect = await docker('docker container inspect --format "{{.HostConfig.RestartPolicy.Name}} {{json .Config.Cmd}}" codify-test-redis');
          expect(inspect.data.trim()).toBe('always ["redis-server","--appendonly","yes"]');

          const env = await docker('docker exec codify-test-redis printenv CODIFY_TEST');
          expect(env.data.trim()).toBe('two');

          const port = await docker('docker port codify-test-redis 6379');
          expect(port.data).toContain('127.0.0.1:16380');
        },
      },
      validateDestroy: async () => {
        // The plan destroys docker too, which removes everything
        expect(await testSpawn('which docker')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });

  it('Keeps named volumes when the container is destroyed', { timeout: 600000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      {
        type: 'docker-container',
        containerName: 'codify-test-alpine',
        image: 'alpine:3',
        command: ['sleep', 'infinity'],
        volumes: ['codify-test-alpine:/data'],
      },
    ], {
      validateApply: async () => {
        const running = await docker('docker container inspect --format "{{.State.Running}}" codify-test-alpine');
        expect(running.data.trim()).toBe('true');
      },
      validateDestroy: async () => {
        expect(await docker('docker container inspect codify-test-alpine')).toMatchObject({ status: SpawnStatus.ERROR });
        expect(await docker('docker volume inspect codify-test-alpine')).toMatchObject({ status: SpawnStatus.SUCCESS });
        await docker('docker volume rm codify-test-alpine');
      },
    });
  });
});
