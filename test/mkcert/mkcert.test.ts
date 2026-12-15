import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import { X509Certificate } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

describe('mkcert resource integration tests', () => {
  const pluginPath = path.resolve('./src/index.ts');
  const certDir = path.join(os.homedir(), 'codify-mkcert-test');
  const certFile = path.join(certDir, 'localhost.pem');
  const keyFile = path.join(certDir, 'localhost-key.pem');
  const caRoot = process.platform === 'darwin'
    ? path.join(os.homedir(), 'Library', 'Application Support', 'mkcert')
    : path.join(os.homedir(), '.local', 'share', 'mkcert');

  afterAll(async () => {
    await fs.rm(certDir, { recursive: true, force: true });
  });

  /** Whether the system trusts the certificate: the keychain on macOS, OpenSSL's default store on Linux */
  async function isTrusted(file: string): Promise<boolean> {
    const command = process.platform === 'darwin'
      ? `security verify-cert -c ${file} -p ssl -s localhost`
      : `openssl verify ${file}`;
    return (await testSpawn(command)).status === SpawnStatus.SUCCESS;
  }

  it('Installs mkcert, trusts its CA, makes a certificate, changes its names and removes everything', { timeout: 600000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'mkcert',
      certificates: [{ certFile: '~/codify-mkcert-test/localhost.pem', domains: ['localhost', '127.0.0.1', '::1'] }],
    }], {
      validateApply: async () => {
        expect(await testSpawn('mkcert -CAROOT')).toMatchObject({ status: SpawnStatus.SUCCESS });
        await fs.access(path.join(caRoot, 'rootCA.pem'));
        await fs.access(keyFile);

        const cert = new X509Certificate(await fs.readFile(certFile));
        expect(cert.subjectAltName).toContain('DNS:localhost');
        expect(cert.subjectAltName).toContain('IP Address:127.0.0.1');
        expect(cert.checkIssued(new X509Certificate(await fs.readFile(path.join(caRoot, 'rootCA.pem'))))).toBe(true);
        expect(await isTrusted(certFile)).toBe(true);
      },
      testModify: {
        modifiedConfigs: [{
          type: 'mkcert',
          certificates: [{ certFile: '~/codify-mkcert-test/localhost.pem', domains: ['localhost', '127.0.0.1', '::1', 'my-app.localhost'] }],
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });

          const cert = new X509Certificate(await fs.readFile(certFile));
          expect(cert.subjectAltName).toContain('DNS:my-app.localhost');
          expect(await isTrusted(certFile)).toBe(true);
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('mkcert -help')).toMatchObject({ status: SpawnStatus.ERROR });
        await expect(fs.access(certFile)).rejects.toThrow();
        await expect(fs.access(keyFile)).rejects.toThrow();
        await expect(fs.access(caRoot)).rejects.toThrow();

        if (process.platform === 'darwin') {
          const { data } = await testSpawn('security find-certificate -a -c mkcert /Library/Keychains/System.keychain');
          expect(data).not.toContain('mkcert development CA');
        } else {
          const { data } = await testSpawn('ls /usr/local/share/ca-certificates /etc/pki/ca-trust/source/anchors /etc/ca-certificates/trust-source/anchors 2>/dev/null || true');
          expect(data).not.toContain('mkcert_development_CA');
        }
      },
    });
  });
});
