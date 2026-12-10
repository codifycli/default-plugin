import chalk from 'chalk';
import {
  CodifyCliSender,
  CreatePlan,
  ExampleConfig,
  Resource,
  ResourceSettings,
  SpawnStatus,
  Utils,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { shellArg } from '../../../utils/shell-escape.js';
import { exampleNotarizationSetup } from '../examples.js';
import {
  CERTIFICATES_PAGE,
  CERTIFICATE_NAMES,
  CertificateType,
  DEVELOPER_ID_CA_URL,
  csrSubject,
  findIdentity,
  parseIdentities,
  pickDownloadedCertificate,
} from '../notarization-utils.js';

export const schema = z.object({
  certificateType: z
    .enum(['application', 'installer'])
    .default('application')
    .describe('application is the "Developer ID Application" certificate that signs apps, command line tools and disk images. installer is the "Developer ID Installer" certificate that signs .pkg installers. Defaults to application.'),
  teamId: z
    .string()
    .regex(/^[\dA-Z]{10}$/)
    .optional()
    .describe('Your 10 character Apple Developer Team ID (Membership details on developer.apple.com, e.g. AB12CD34EF). When set, only a certificate of this team counts. Useful when you belong to several teams.'),
  commonName: z
    .string()
    .optional()
    .describe('Name written in the certificate signing request. Defaults to your full name on this Mac. Apple replaces it with your team\'s name in the certificate.'),
  email: z
    .string()
    .optional()
    .describe('Email written in the certificate signing request, usually your Apple Account email (e.g. ada@example.com).'),
})
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/apple-notarization/developer-id-certificate/README.md' })
  .describe('Gets a Developer ID certificate into your login keychain so you can sign Mac apps and installers for distribution outside the Mac App Store. Creates the private key and signing request, opens the Apple Developer site, waits for you to download the certificate, then imports it. macOS only.');

export type DeveloperIdCertificateConfig = z.infer<typeof schema>;

const defaultConfig: Partial<DeveloperIdCertificateConfig> = {
  certificateType: 'application',
};

const exampleAppAndInstaller: ExampleConfig = {
  title: 'Certificates for an app and its installer',
  description: 'Gets both Developer ID certificates for one team, for apps shipped as a .pkg installer.',
  configs: [
    { type: 'developer-id-certificate', certificateType: 'application', teamId: 'AB12CD34EF', os: ['macOS'] },
    { type: 'developer-id-certificate', certificateType: 'installer', teamId: 'AB12CD34EF', os: ['macOS'] },
  ],
};

const KEYCHAIN = path.join(os.homedir(), 'Library', 'Keychains', 'login.keychain-db');

export class DeveloperIdCertificateResource extends Resource<DeveloperIdCertificateConfig> {
  getSettings(): ResourceSettings<DeveloperIdCertificateConfig> {
    return {
      id: 'developer-id-certificate',
      operatingSystems: [OS.Darwin],
      schema,
      parameterSettings: {
        teamId: { primary: true },
        commonName: { setting: true },
        email: { setting: true, primary: true },
      },
      allowMultiple: {
        identifyingParameters: ['certificateType'],
      },
      import: {
        disabled: true,
      },
      destroy: {
        mode: 'never',
      },
      registry: {
        category: ResourceCategory.MOBILE_DEVELOPMENT,
        keywords: ['codesign', 'code-signing', 'notarization', 'gatekeeper', 'keychain', 'apple'],
        homepage: 'https://developer.apple.com/developer-id/',
        defaultConfig,
        exampleConfigs: {
          example1: exampleAppAndInstaller,
          example2: exampleNotarizationSetup,
        },
      },
    };
  }

  async refresh(parameters: Partial<DeveloperIdCertificateConfig>): Promise<Partial<DeveloperIdCertificateConfig> | null> {
    const type = parameters.certificateType ?? 'application';
    const identity = findIdentity(await this.listIdentities(), type, parameters.teamId);
    if (!identity) {
      return null;
    }

    return {
      certificateType: type,
      ...(parameters.teamId ? { teamId: identity.teamId ?? undefined } : {}),
    };
  }

  async create(plan: CreatePlan<DeveloperIdCertificateConfig>): Promise<void> {
    const $ = getPty();
    const type = plan.desiredConfig.certificateType ?? 'application';
    const { teamId, email } = plan.desiredConfig;

    // Kept until the certificate is imported, so an apply that stops half way can pick up with the same key.
    const workDir = path.join(os.homedir(), '.codify', 'developer-id', type);
    const keyPath = path.join(workDir, 'private-key.pem');
    const csrPath = path.join(workDir, 'CertificateSigningRequest.certSigningRequest');
    await fs.mkdir(workDir, { recursive: true, mode: 0o700 });

    if (!(await exists(keyPath)) || !(await exists(csrPath))) {
      const commonName = plan.desiredConfig.commonName || (await this.fullName());
      await $.spawn(`openssl genrsa -out ${shellArg(keyPath)} 2048`);
      await fs.chmod(keyPath, 0o600);
      await $.spawn(`openssl req -new -key ${shellArg(keyPath)} -out ${shellArg(csrPath)} -subj ${shellArg(csrSubject(commonName, email))}`);
    }

    const downloads = path.join(os.homedir(), 'Downloads');
    const since = Date.now() - 1000;
    await $.spawnSafe(`open ${shellArg(CERTIFICATES_PAGE)}`);
    await $.spawnSafe(`open -R ${shellArg(csrPath)}`);

    let certificatePath: string | undefined;
    let problem = '';
    while (!certificatePath) {
      await CodifyCliSender.requestPressKeyToContinuePrompt(this.instructions(type, csrPath, problem));

      const name = pickDownloadedCertificate(await listFiles(downloads), type, since);
      if (!name) {
        problem = `No new .cer file in ${downloads}. Download the certificate from the Apple Developer site first.`;
        continue;
      }

      const candidate = path.join(downloads, name);
      if (!(await this.matchesKey(candidate, keyPath))) {
        problem = `${name} wasn't made from this signing request. Create the certificate again with ${path.basename(csrPath)}.`;
        continue;
      }

      certificatePath = candidate;
    }

    await this.importIntermediateCertificate(workDir);
    await $.spawn(`security import ${shellArg(keyPath)} -k ${shellArg(KEYCHAIN)} -t priv -f openssl -T /usr/bin/codesign -T /usr/bin/productsign -T /usr/bin/productbuild`);
    await $.spawn(`security import ${shellArg(certificatePath)} -k ${shellArg(KEYCHAIN)}`);

    const identity = findIdentity(await this.listIdentities(), type, teamId);
    if (!identity) {
      throw new Error(`The certificate was imported, but macOS doesn't list a valid "${CERTIFICATE_NAMES[type]}" identity${teamId ? ` for team ${teamId}` : ''}. Open Keychain Access and check the certificate under My Certificates.`);
    }

    await fs.rm(keyPath, { force: true });
    Utils.log(`Imported "${identity.name}" and its private key into your login keychain. The private key only exists there now: export it from Keychain Access (My Certificates > right click > Export) to back it up.`);
  }

  async destroy(): Promise<void> {}

  private async listIdentities() {
    const $ = getPty();
    // Installer certificates aren't listed under the code signing policy, and app certificates are listed under both.
    const basic = await $.spawnSafe('security find-identity -v');
    const codesigning = await $.spawnSafe('security find-identity -v -p codesigning');
    return parseIdentities([basic, codesigning]
      .filter(({ status }) => status === SpawnStatus.SUCCESS)
      .map(({ data }) => data)
      .join('\n'));
  }

  private async fullName(): Promise<string> {
    const { data, status } = await getPty().spawnSafe('id -F');
    return status === SpawnStatus.SUCCESS && data.trim() ? data.trim() : os.userInfo().username;
  }

  private async matchesKey(certificatePath: string, keyPath: string): Promise<boolean> {
    const $ = getPty();
    const certificate = await $.spawnSafe(`openssl x509 -inform DER -in ${shellArg(certificatePath)} -noout -modulus`);
    const key = await $.spawnSafe(`openssl rsa -in ${shellArg(keyPath)} -noout -modulus`);
    return certificate.status === SpawnStatus.SUCCESS
      && key.status === SpawnStatus.SUCCESS
      && certificate.data.trim() === key.data.trim();
  }

  // An "already exists" error is fine: the certificate is in the keychain.
  private async importIntermediateCertificate(workDir: string): Promise<void> {
    const $ = getPty();
    const caPath = path.join(workDir, 'DeveloperIDG2CA.cer');
    await $.spawn(`curl -fsSL -o ${shellArg(caPath)} ${shellArg(DEVELOPER_ID_CA_URL)}`);
    await $.spawnSafe(`security import ${shellArg(caPath)} -k ${shellArg(KEYCHAIN)}`);
  }

  private instructions(type: CertificateType, csrPath: string, problem: string): string {
    return [
      ...(problem ? [chalk.redBright(problem), ''] : []),
      chalk.bold(`Create your ${CERTIFICATE_NAMES[type]} certificate`),
      'The Apple Developer site is open in your browser (only the Account Holder of the team can do this):',
      `  1. Pick "${CERTIFICATE_NAMES[type]}" and click Continue. Keep the G2 Sub-CA profile.`,
      '  2. Upload this signing request (it is selected in Finder):',
      `     ${csrPath}`,
      '  3. Click Download. Codify picks up the .cer from your Downloads folder.',
      '',
      chalk.underline(CERTIFICATES_PAGE),
      '',
      'Press any key once it is downloaded.',
    ].join('\n');
  }
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function listFiles(dir: string) {
  try {
    const names = await fs.readdir(dir);
    const stats = await Promise.all(names.map(async (name) => {
      try {
        return { name, modifiedMs: (await fs.stat(path.join(dir, name))).mtimeMs };
      } catch {
        return null;
      }
    }));
    return stats.filter((entry) => entry !== null);
  } catch {
    return [];
  }
}
