export type CertificateType = 'application' | 'installer';

/** The name Apple gives each kind of Developer ID certificate, as it appears in the keychain. */
export const CERTIFICATE_NAMES: Record<CertificateType, string> = {
  application: 'Developer ID Application',
  installer: 'Developer ID Installer',
};

/** The file name the Apple Developer site gives the certificate when you download it (developerID_application.cer). */
export const DOWNLOAD_PREFIXES: Record<CertificateType, string> = {
  application: 'developerid_application',
  installer: 'developerid_installer',
};

/** Apple's intermediate certificate for Developer ID. Without it macOS doesn't trust the new certificate. */
export const DEVELOPER_ID_CA_URL = 'https://www.apple.com/certificateauthority/DeveloperIDG2CA.cer';

export const CERTIFICATES_PAGE = 'https://developer.apple.com/account/resources/certificates/add';

/** The keychain service notarytool stores its profiles under. */
export const NOTARYTOOL_KEYCHAIN_SERVICE = 'com.apple.gke.notary.tool';

export interface SigningIdentity {
  hash: string;
  name: string;
  type: CertificateType | null;
  teamId: string | null;
}

/**
 * Parses the output of `security find-identity -v`:
 *   1) 4E1C...9A "Developer ID Application: Ada Lovelace (AB12CD34EF)"
 *      1 valid identities found
 * Duplicates (the same identity listed under two policies) are removed.
 */
export function parseIdentities(output: string): SigningIdentity[] {
  const identities = new Map<string, SigningIdentity>();
  for (const match of output.matchAll(/^\s*\d+\)\s+([\dA-F]{40})\s+"(.+)"\s*$/gim)) {
    const [, hash, name] = match;
    const teamMatch = name.match(/\(([\dA-Z]{10})\)$/);
    const type = (Object.keys(CERTIFICATE_NAMES) as CertificateType[])
      .find((key) => name.startsWith(`${CERTIFICATE_NAMES[key]}:`)) ?? null;

    identities.set(hash.toUpperCase(), { hash: hash.toUpperCase(), name, type, teamId: teamMatch?.[1] ?? null });
  }

  return [...identities.values()];
}

/** The identity of this type (and team, when one is given), or undefined. */
export function findIdentity(identities: SigningIdentity[], type: CertificateType, teamId?: string): SigningIdentity | undefined {
  return identities.find((identity) => identity.type === type && (!teamId || identity.teamId === teamId));
}

/** The -subj value of `openssl req`: slashes and backslashes in the values are escaped. */
export function csrSubject(commonName: string, email?: string): string {
  const escape = (value: string) => value.replaceAll('\\', '\\\\').replaceAll('/', '\\/');
  return [
    ...(email ? [`/emailAddress=${escape(email)}`] : []),
    `/CN=${escape(commonName)}`,
  ].join('');
}

export interface DownloadedFile {
  name: string;
  modifiedMs: number;
}

/**
 * The certificate the user just downloaded: the newest .cer modified since `sinceMs` whose name starts like Apple's
 * (developerID_application.cer, developerID_application (1).cer), else the newest .cer since then.
 */
export function pickDownloadedCertificate(files: DownloadedFile[], type: CertificateType, sinceMs: number): string | undefined {
  const recent = files
    .filter(({ name, modifiedMs }) => name.toLowerCase().endsWith('.cer') && modifiedMs >= sinceMs)
    .sort((a, b) => b.modifiedMs - a.modifiedMs);

  return (recent.find(({ name }) => name.toLowerCase().startsWith(DOWNLOAD_PREFIXES[type])) ?? recent[0])?.name;
}

/** notarytool's keychain account for a profile. */
export function notarytoolAccount(profile: string): string {
  return `${NOTARYTOOL_KEYCHAIN_SERVICE}.saved-creds.${profile}`;
}

export type NotarytoolHistoryResult = 'found' | 'missing' | 'invalid';

/**
 * Reads the result of `xcrun notarytool history --keychain-profile <profile>`. A missing profile prints
 * "No Keychain password item found for profile: <profile>". Any other failure (a revoked password or key, no network)
 * counts as invalid.
 */
export function parseHistoryResult(output: string, succeeded: boolean): NotarytoolHistoryResult {
  if (succeeded) {
    return 'found';
  }

  return /No Keychain password item found/i.test(output) ? 'missing' : 'invalid';
}
