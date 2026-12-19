import { PackageManager, SpawnStatus, Utils, getPty } from '@codifycli/plugin-core';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { downloadFile } from '../../utils/download.js';
import { shellArg } from '../../utils/shell-escape.js';
import { InstallKind, installKind, parseSha256 } from './kubernetes-utils.js';

/**
 * Downloads a single binary and its .sha256 file, checks the hash and installs it as /usr/local/bin/<name>.
 * This is what the Kubernetes and minikube docs tell you to do on Linux, without needing curl.
 */
export async function installReleaseBinary(name: string, url: string): Promise<void> {
  const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), `codify-${name}-`));
  try {
    const binary = path.join(temporaryDir, name);
    const checksumFile = path.join(temporaryDir, `${name}.sha256`);
    await downloadFile(url, binary);
    await downloadFile(`${url}.sha256`, checksumFile);

    const expected = parseSha256(await fs.readFile(checksumFile, 'utf8'));
    const actual = createHash('sha256').update(await fs.readFile(binary)).digest('hex');
    if (actual !== expected) {
      throw new Error(`The ${name} download from ${url} doesn't match its published SHA-256 checksum. Try again later.`);
    }

    await getPty().spawn(`install -D -m 755 ${shellArg(binary)} /usr/local/bin/${name}`, { requiresRoot: true });
  } finally {
    await fs.rm(temporaryDir, { recursive: true, force: true });
  }
}

/**
 * Downloads a release .tar.gz and its .sha256 file, checks the hash and installs one file from inside it as
 * /usr/local/bin/<name>. Helm publishes its Linux builds this way (helm-v4.1.3-linux-amd64.tar.gz holding
 * linux-amd64/helm).
 */
export async function installReleaseArchive(name: string, url: string, pathInArchive: string): Promise<void> {
  const temporaryDir = await fs.mkdtemp(path.join(os.tmpdir(), `codify-${name}-`));
  try {
    const archive = path.join(temporaryDir, `${name}.tar.gz`);
    const checksumFile = path.join(temporaryDir, `${name}.sha256`);
    await downloadFile(url, archive);
    await downloadFile(`${url}.sha256`, checksumFile);

    const expected = parseSha256(await fs.readFile(checksumFile, 'utf8'));
    const actual = createHash('sha256').update(await fs.readFile(archive)).digest('hex');
    if (actual !== expected) {
      throw new Error(`The ${name} download from ${url} doesn't match its published SHA-256 checksum. Try again later.`);
    }

    const $ = getPty();
    await $.spawn(`tar -xzf ${shellArg(archive)} -C ${shellArg(temporaryDir)} ${shellArg(pathInArchive)}`);
    await $.spawn(`install -D -m 755 ${shellArg(path.join(temporaryDir, pathInArchive))} /usr/local/bin/${name}`, { requiresRoot: true });
  } finally {
    await fs.rm(temporaryDir, { recursive: true, force: true });
  }
}

/** Where the binary on PATH came from, with symlinks resolved */
export async function findInstall(binary: string, brewFormula: string): Promise<{ kind: InstallKind; realPath: string }> {
  const { status, data } = await getPty().spawnSafe(`command -v ${binary}`, { interactive: true });
  const found = status === SpawnStatus.SUCCESS ? data.trim().split('\n').at(-1)!.trim() : '';
  if (!found.startsWith('/')) {
    return { kind: 'other', realPath: '' };
  }

  const realPath = await fs.realpath(found).catch(() => found);
  return { kind: installKind(realPath, binary, brewFormula, Utils.isArchBased()), realPath };
}

/** Removes what Codify installed: the Homebrew formula, the pacman package or the binary in /usr/local/bin */
export async function uninstallBinary(binary: string, brewFormula: string): Promise<void> {
  const { kind, realPath } = await findInstall(binary, brewFormula);
  switch (kind) {
    case 'homebrew':
    case 'pacman': {
      await Utils.uninstallViaPkgMgr(binary, { [PackageManager.BREW]: { packageName: brewFormula } });
      break;
    }

    case 'release': {
      await getPty().spawn(`rm -f /usr/local/bin/${binary}`, { requiresRoot: true });
      break;
    }

    default: {
      if (realPath) {
        Utils.log(`Leaving ${realPath}: ${binary} was installed there by something other than Codify (Docker Desktop, snap, gcloud...). Remove it the way you installed it.`);
      }
    }
  }
}
