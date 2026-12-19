import { describe, expect, it } from 'vitest';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { SpawnStatus, Utils } from '@codifycli/plugin-core';

// Installs Docker itself (the docker resource), on a machine that can run the Docker daemon. GitHub's macOS runners are
// virtual machines without nested virtualization, so Docker Desktop can't start there.
describe('Test docker-container', { skip: Utils.isMacOS() && Boolean(process.env.CI) }, async () => {
  const pluginPath = path.resolve('./src/index.ts');

  // sg reaches the daemon when the user was added to the docker group in this login session
  const docker = (command: string) => testSpawn(`docker info >/dev/null 2>&1 && ${command} || sg docker -c ${JSON.stringify(command)}`);
  const containerId = async (name: string) => (await docker(`docker container inspect --format "{{.Id}}" ${name}`)).data.trim();

  it('Runs, recreates and removes a container', { timeout: 600000 }, async () => {
    const redis = {
      type: 'docker-container',
      containerName: 'codify-test-redis',
      image: 'redis:7',
      ports: ['127.0.0.1:16379:6379'],
      env: { CODIFY_TEST: 'one' },
      volumes: ['codify-test-redis:/data'],
    };
    const recreated = {
      ...redis,
      ports: ['127.0.0.1:16380:6379'],
      env: { CODIFY_TEST: 'two' },
      restart: 'always',
      command: ['redis-server', '--appendonly', 'yes'],
    };

    let firstId = '';
    let failed = false;
    try {
      // Uninstalled below, after the recreate
      await PluginTester.fullTest(pluginPath, [{ type: 'docker' }, redis], {
        skipUninstall: true,
        validateApply: async () => {
          const running = await docker('docker container inspect --format "{{.State.Running}} {{.HostConfig.RestartPolicy.Name}}" codify-test-redis');
          expect(running.status).toBe(SpawnStatus.SUCCESS);
          expect(running.data.trim()).toBe('true unless-stopped');

          const env = await docker('docker exec codify-test-redis printenv CODIFY_TEST');
          expect(env.data.trim()).toBe('one');

          const label = await docker('docker container inspect --format "{{index .Config.Labels \\"codify.managed\\"}}" codify-test-redis');
          expect(label.data.trim()).toBe('true');

          firstId = await containerId('codify-test-redis');
        },
        testModify: {
          // Only the resource that changes, and only restart: docker container update changes it in place. Ports, env
          // and command need a new container, which is a recreate (below), not a modify.
          modifiedConfigs: [{ ...redis, restart: 'always' }],
          validateModify: async () => {
            const restart = await docker('docker container inspect --format "{{.HostConfig.RestartPolicy.Name}}" codify-test-redis');
            expect(restart.data.trim()).toBe('always');
            expect(await containerId('codify-test-redis')).toBe(firstId);
          },
        },
      });

      // Changing the ports, env and command replaces the container
      await PluginTester.install(pluginPath, [recreated]);

      const inspect = await docker('docker container inspect --format "{{.HostConfig.RestartPolicy.Name}} {{json .Config.Cmd}}" codify-test-redis');
      expect(inspect.data.trim()).toBe('always ["redis-server","--appendonly","yes"]');

      const env = await docker('docker exec codify-test-redis printenv CODIFY_TEST');
      expect(env.data.trim()).toBe('two');

      const port = await docker('docker port codify-test-redis 6379');
      expect(port.data).toContain('127.0.0.1:16380');
      expect(await containerId('codify-test-redis')).not.toBe(firstId);
    } catch (error) {
      failed = true;
      throw error;
    } finally {
      await PluginTester.uninstall(pluginPath, [recreated]);
      await docker('docker volume rm codify-test-redis');
      await PluginTester.uninstall(pluginPath, [{ type: 'docker' }], failed ? undefined : {
        validateDestroy: async () => {
          expect(await testSpawn('which docker')).toMatchObject({ status: SpawnStatus.ERROR });
        },
      });
    }
  });

  it('Keeps named volumes when the container is destroyed', { timeout: 600000 }, async () => {
    const alpine = {
      type: 'docker-container',
      containerName: 'codify-test-alpine',
      image: 'alpine:3',
      command: ['sleep', 'infinity'],
      volumes: ['codify-test-alpine:/data'],
    };

    let destroyed = false;
    try {
      // Destroys the container on its own first, so Docker is still there to check the volume
      await PluginTester.fullTest(pluginPath, [{ type: 'docker' }, alpine], {
        skipUninstall: true,
        validateApply: async () => {
          const running = await docker('docker container inspect --format "{{.State.Running}}" codify-test-alpine');
          expect(running.data.trim()).toBe('true');
        },
      });

      await PluginTester.uninstall(pluginPath, [alpine], {
        validateDestroy: async () => {
          expect(await docker('docker container inspect codify-test-alpine')).toMatchObject({ status: SpawnStatus.ERROR });
          expect(await docker('docker volume inspect codify-test-alpine')).toMatchObject({ status: SpawnStatus.SUCCESS });
        },
      });
      destroyed = true;
    } finally {
      if (!destroyed) {
        await PluginTester.uninstall(pluginPath, [alpine]);
      }

      await docker('docker volume rm codify-test-alpine');
      await PluginTester.uninstall(pluginPath, [{ type: 'docker' }]);
    }
  });
});
