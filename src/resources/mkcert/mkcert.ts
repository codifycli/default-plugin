import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  PackageManager,
  ParameterChange,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import { X509Certificate } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { downloadFile } from '../../utils/download.js';
import { FileUtils } from '../../utils/file-utils.js';
import { shellArg } from '../../utils/shell-escape.js';
import { MkcertCertificatesParameter } from './certificates-parameter.js';
import {
  RELEASE_BINARY,
  caRootDir,
  installKind,
  isFingerprintListed,
  linuxDownloadUrl,
  linuxTrustFiles,
} from './mkcert-utils.js';

const NAME_REGEX = /^[\w*.:@-]+$/;
const SYSTEM_KEYCHAIN = '/Library/Keychains/System.keychain';

export const schema = z.object({
  installCa: z.boolean()
    .describe('Create mkcert\'s local certificate authority and add it to the system\'s trusted certificates (mkcert -install), so browsers, curl and most tools accept the certificates it makes. Firefox and Chrome on Linux are covered too: Codify installs certutil for them. Defaults to true.')
    .optional(),
  certificates: z.array(z.object({
    certFile: z.string()
      .describe('Where to write the certificate, e.g. "~/projects/my-app/certs/localhost.pem". Missing folders are created.'),
    keyFile: z.string()
      .describe('Where to write the private key. Defaults to the certificate\'s name with -key.pem (localhost.pem => localhost-key.pem), or .key for a .crt file.')
      .optional(),
    domains: z.array(z.string().regex(NAME_REGEX).describe('A host name, wildcard or IP address, e.g. "localhost", "*.my-app.localhost", "127.0.0.1", "::1".'))
      .min(1)
      .describe('The names the certificate is valid for, e.g. ["localhost", "127.0.0.1", "::1"]. Names under .localhost reach your own computer without editing /etc/hosts.'),
  }))
    .describe('Certificate and key files to make with the local CA, for dev servers that serve HTTPS (Vite, Next.js, nginx, Caddy). A certificate is made again when its names change, when it was signed by another CA or when it has less than 30 days left.')
    .optional(),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/mkcert/README.md' })
  .describe('Installs mkcert and trusts its local certificate authority, so HTTPS on localhost works without browser warnings, and makes certificate and key files for your local domains.');

export type MkcertConfig = z.infer<typeof schema>;
export type MkcertCertificate = NonNullable<MkcertConfig['certificates']>[number];

const defaultConfig: Partial<MkcertConfig> = {
  installCa: true,
  certificates: [],
}

const exampleLocalhost: ExampleConfig = {
  title: 'Trusted HTTPS for localhost',
  description: 'Trust a local certificate authority and make a certificate for localhost and a .localhost name for a project, ready for a dev server.',
  configs: [{
    type: 'mkcert',
    installCa: true,
    certificates: [{
      certFile: '~/projects/my-app/certs/localhost.pem',
      domains: ['localhost', 'my-app.localhost', '127.0.0.1', '::1'],
    }],
  }],
}

const exampleNode: ExampleConfig = {
  title: 'Local HTTPS that Node.js trusts too',
  description: 'Make a wildcard certificate and point NODE_EXTRA_CA_CERTS at the local CA, because Node.js ignores the system\'s trusted certificates.',
  configs: [
    {
      type: 'mkcert',
      certificates: [{
        certFile: '~/certs/dev.pem',
        keyFile: '~/certs/dev-key.pem',
        domains: ['localhost', '*.dev.localhost', '127.0.0.1'],
      }],
    },
    {
      type: 'env-var',
      variable: 'NODE_EXTRA_CA_CERTS',
      value: '$HOME/Library/Application Support/mkcert/rootCA.pem',
      os: ['macOS'],
    },
    {
      type: 'env-var',
      variable: 'NODE_EXTRA_CA_CERTS',
      value: '$HOME/.local/share/mkcert/rootCA.pem',
      os: ['linux'],
    },
  ],
}

export class MkcertResource extends Resource<MkcertConfig> {
  getSettings(): ResourceSettings<MkcertConfig> {
    return {
      id: 'mkcert',
      operatingSystems: [OS.Darwin, OS.Linux],
      requires: { macOS: ['homebrew'] },
      schema,
      parameterSettings: {
        installCa: { type: 'boolean', default: true, canModify: true },
        certificates: { stateful: new MkcertCertificatesParameter(), order: 1, primary: true },
      },
      // The certificates were signed by the CA that destroy deletes: they go first
      destroy: { removeStatefulParametersFirst: true },
      registry: {
        category: ResourceCategory.UTILITIES,
        keywords: ['https', 'ssl', 'tls', 'certificate', 'localhost', 'ca', 'self-signed', 'dev-server'],
        homepage: 'https://github.com/FiloSottile/mkcert',
        defaultConfig,
        exampleConfigs: {
          example1: exampleLocalhost,
          example2: exampleNode,
        },
      },
    }
  }

  override async refresh(parameters: Partial<MkcertConfig>): Promise<Partial<MkcertConfig> | null> {
    const $ = getPty();
    if ((await $.spawnSafe('which mkcert')).status !== SpawnStatus.SUCCESS) {
      return null;
    }

    return parameters.installCa === undefined ? {} : { installCa: await isCaTrusted() };
  }

  override async create(plan: CreatePlan<MkcertConfig>): Promise<void> {
    if (Utils.isMacOS()) {
      await Utils.installViaPkgMgr('mkcert', undefined, PackageManager.BREW);
    } else if (Utils.isArchBased()) {
      await Utils.installViaPkgMgr('mkcert');
    } else {
      await installRelease();
    }

    if (plan.desiredConfig.installCa !== false) {
      await installCa();
    }
  }

  override async modify(pc: ParameterChange<MkcertConfig>, _plan: ModifyPlan<MkcertConfig>): Promise<void> {
    if (pc.name === 'installCa') {
      await (pc.newValue === false ? uninstallCa() : installCa());
    }
  }

  override async destroy(_plan: DestroyPlan<MkcertConfig>): Promise<void> {
    const $ = getPty();
    const binary = await findBinary();
    if (binary) {
      await uninstallCa();
    }

    const caRoot = caRootDir();
    if (await FileUtils.dirExists(caRoot)) {
      await fs.rm(caRoot, { recursive: true, force: true });
      Utils.log(`Deleted mkcert's certificate authority in ${caRoot}. Certificates it signed are no longer trusted.`);
    }

    switch (installKind(binary, Utils.isArchBased())) {
      case 'homebrew': {
        await Utils.uninstallViaPkgMgr('mkcert', undefined, PackageManager.BREW);
        break;
      }

      case 'pacman': {
        await Utils.uninstallViaPkgMgr('mkcert');
        break;
      }

      case 'release': {
        await $.spawn(`rm -f ${RELEASE_BINARY}`, { requiresRoot: true });
        break;
      }

      default: {
        if (binary) {
          Utils.log(`Leaving ${binary}: mkcert was installed there by something other than Codify. Remove it the way you installed it.`);
        }
      }
    }
  }
}

/** The static binary from mkcert's download link, into /usr/local/bin (mkcert isn't packaged for every distribution) */
async function installRelease(): Promise<void> {
  const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-mkcert-'));
  try {
    const file = path.join(temporaryDir, 'mkcert');
    await downloadFile(linuxDownloadUrl(), file);
    await getPty().spawn(`install -m 755 ${shellArg(file)} ${RELEASE_BINARY}`, { requiresRoot: true });
  } finally {
    await fs.rm(temporaryDir, { recursive: true, force: true });
  }
}

/** The real path of the mkcert on PATH (symlinks resolved), or '' */
async function findBinary(): Promise<string> {
  const { status, data } = await getPty().spawnSafe('command -v mkcert', { interactive: true });
  const binary = status === SpawnStatus.SUCCESS ? data.trim().split('\n').at(-1)!.trim() : '';
  return binary ? fs.realpath(binary).catch(() => binary) : '';
}

/**
 * Firefox, and Chrome on Linux, keep their own certificate stores (NSS), which mkcert fills with certutil. It comes with
 * nss (Homebrew, pacman), libnss3-tools (apt) or nss-tools (dnf, yum). On macOS it's only needed for Firefox.
 */
async function ensureCertutil(): Promise<void> {
  const $ = getPty();
  if ((await $.spawnSafe('command -v certutil', { interactive: true })).status === SpawnStatus.SUCCESS) {
    return;
  }

  if (Utils.isMacOS()) {
    if (await FileUtils.dirExists('/Applications/Firefox.app')) {
      Utils.log('Installing nss with Homebrew, so Firefox trusts mkcert\'s certificates too.');
      await Utils.installViaPkgMgr('nss', undefined, PackageManager.BREW);
    }

    return;
  }

  Utils.log('Installing certutil, so Firefox and Chrome trust mkcert\'s certificates too.');
  await Utils.installViaPkgMgr('libnss3-tools', {
    [PackageManager.DNF]: { packageName: 'nss-tools' },
    [PackageManager.YUM]: { packageName: 'nss-tools' },
    [PackageManager.PACMAN]: { packageName: 'nss' },
  });
}

/**
 * mkcert -install in two steps. As the user, it creates the CA in the user's folder and adds it to the browsers' stores
 * (their profiles are the user's). Then as root, with the same CA folder, it adds it to the system store, so Codify asks
 * for the password instead of mkcert running sudo itself.
 */
async function installCa(): Promise<void> {
  const $ = getPty();
  await ensureCertutil();

  const binary = await findBinary();
  await $.spawn('TRUST_STORES=nss mkcert -install', { interactive: true });
  await $.spawn(`env CAROOT=${shellArg(caRootDir())} TRUST_STORES=system ${shellArg(binary)} -install`, { requiresRoot: true });
}

async function uninstallCa(): Promise<void> {
  const $ = getPty();
  const caRoot = caRootDir();
  if (!(await FileUtils.fileExists(path.join(caRoot, 'rootCA.pem')))) {
    return;
  }

  await $.spawnSafe('TRUST_STORES=nss mkcert -uninstall', { interactive: true });

  if (Utils.isMacOS()) {
    // mkcert -uninstall removes the trust setting with security remove-trusted-cert, which waits for a GUI
    // authorization even as root. Deleting the certificate from the System keychain needs no dialog.
    const fingerprint = await caFingerprint();
    const { data } = await $.spawnSafe(`security find-certificate -a -Z -c mkcert ${SYSTEM_KEYCHAIN}`);
    if (fingerprint && isFingerprintListed(data, fingerprint)) {
      await $.spawn(`security delete-certificate -Z ${fingerprint.replaceAll(':', '')} ${SYSTEM_KEYCHAIN}`, { requiresRoot: true });
    }

    return;
  }

  const binary = await findBinary();
  await $.spawn(`env CAROOT=${shellArg(caRoot)} TRUST_STORES=system ${shellArg(binary)} -uninstall`, { requiresRoot: true });
}

/** The SHA-1 fingerprint of mkcert's CA certificate (AB:CD:...), or null when there is none */
async function caFingerprint(): Promise<null | string> {
  try {
    return new X509Certificate(await fs.readFile(path.join(caRootDir(), 'rootCA.pem'))).fingerprint;
  } catch {
    return null;
  }
}

/** Whether the CA in the CA folder is in the system's trusted certificates */
async function isCaTrusted(): Promise<boolean> {
  let ca: X509Certificate;
  try {
    ca = new X509Certificate(await fs.readFile(path.join(caRootDir(), 'rootCA.pem')));
  } catch {
    return false;
  }

  if (Utils.isMacOS()) {
    const { data } = await getPty().spawnSafe(`security find-certificate -a -Z -c mkcert ${SYSTEM_KEYCHAIN}`);
    return isFingerprintListed(data, ca.fingerprint);
  }

  for (const file of linuxTrustFiles(ca.serialNumber)) {
    if (await FileUtils.fileExists(file)) {
      return true;
    }
  }

  return false;
}
