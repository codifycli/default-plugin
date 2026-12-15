import { Plan, StatefulParameter, StatefulParameterSetting, getPty } from '@codifycli/plugin-core';
import { X509Certificate } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

import { shellArg, shellArgs } from '../../utils/shell-escape.js';
import type { MkcertCertificate, MkcertConfig } from './mkcert.js';
import { caRootDir, defaultKeyFile, expandHome, needsRenewal, parseSubjectAltName, sameNames } from './mkcert-utils.js';

const sameFile = (a: MkcertCertificate, b: MkcertCertificate) => expandHome(a.certFile) === expandHome(b.certFile);

/**
 * Certificate and key files made with mkcert. Refresh reads the declared files: a certificate counts as there when it
 * holds the declared names, was signed by the current mkcert CA and has more than 30 days left. Otherwise it is made
 * again (with a new key).
 */
export class MkcertCertificatesParameter extends StatefulParameter<MkcertConfig, MkcertCertificate[]> {
  getSettings(): StatefulParameterSetting {
    return {
      type: 'array',
      key: 'certFile',
    };
  }

  async refresh(desired: MkcertCertificate[] | null): Promise<MkcertCertificate[] | null> {
    if (!desired) {
      return null;
    }

    const ca = await readCertificate(path.join(caRootDir(), 'rootCA.pem'));
    const current: MkcertCertificate[] = [];
    for (const certificate of desired) {
      const found = await readDeclared(certificate, ca);
      if (found) {
        current.push(found);
      }
    }

    return current;
  }

  async add(value: MkcertCertificate[], _plan: Plan<MkcertConfig>): Promise<void> {
    for (const certificate of value) {
      await makeCertificate(certificate);
    }
  }

  async modify(newValue: MkcertCertificate[], previousValue: MkcertCertificate[], plan: Plan<MkcertConfig>): Promise<void> {
    for (const certificate of newValue) {
      const previous = previousValue.find((p) => sameFile(p, certificate));
      if (!previous || !sameNames(previous.domains, certificate.domains)
        || (previous.keyFile ?? defaultKeyFile(previous.certFile)) !== (certificate.keyFile ?? defaultKeyFile(certificate.certFile))) {
        await makeCertificate(certificate);
      }
    }

    if (plan.isStateful) {
      for (const previous of previousValue.filter((p) => !newValue.some((n) => sameFile(n, p)))) {
        await removeCertificate(previous);
      }
    }
  }

  async remove(value: MkcertCertificate[], _plan: Plan<MkcertConfig>): Promise<void> {
    for (const certificate of value) {
      await removeCertificate(certificate);
    }
  }
}

function files(certificate: MkcertCertificate): { cert: string; key: string } {
  return {
    cert: expandHome(certificate.certFile),
    key: expandHome(certificate.keyFile ?? defaultKeyFile(certificate.certFile)),
  };
}

async function readCertificate(file: string): Promise<null | X509Certificate> {
  try {
    return new X509Certificate(await fs.readFile(file));
  } catch {
    return null;
  }
}

async function readDeclared(certificate: MkcertCertificate, ca: null | X509Certificate): Promise<MkcertCertificate | null> {
  const { cert: certFile, key: keyFile } = files(certificate);
  const cert = await readCertificate(certFile);
  const hasKey = await fs.access(keyFile).then(() => true, () => false);
  if (!cert || !hasKey || !ca || !cert.checkIssued(ca) || needsRenewal(new Date(cert.validTo))) {
    return null;
  }

  const names = parseSubjectAltName(cert.subjectAltName);
  return {
    ...certificate,
    // The config's order and spelling when the certificate holds the same names
    domains: sameNames(names, certificate.domains) ? certificate.domains : names,
  };
}

async function makeCertificate(certificate: MkcertCertificate): Promise<void> {
  const { cert, key } = files(certificate);
  await fs.mkdir(path.dirname(cert), { recursive: true });
  await fs.mkdir(path.dirname(key), { recursive: true });

  await getPty().spawn(
    `mkcert -cert-file ${shellArg(cert)} -key-file ${shellArg(key)} ${shellArgs(certificate.domains)}`,
    { interactive: true },
  );
}

async function removeCertificate(certificate: MkcertCertificate): Promise<void> {
  const { cert, key } = files(certificate);
  await fs.rm(cert, { force: true });
  await fs.rm(key, { force: true });
}
