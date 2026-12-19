import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

/**
 * App Store Connect API helpers: where Codify keeps the API key, how requests are signed, and the few endpoints the
 * resources use. https://developer.apple.com/documentation/appstoreconnectapi
 */

export const API_BASE = 'https://api.appstoreconnect.apple.com';
export const KEYS_PAGE = 'https://appstoreconnect.apple.com/access/integrations/api';
export const APPS_PAGE = 'https://appstoreconnect.apple.com/apps';
export const AGREEMENTS_PAGE = 'https://appstoreconnect.apple.com/business';
export const ENROLL_PAGE = 'https://developer.apple.com/programs/enroll/';
export const MEMBERSHIP_PAGE = 'https://developer.apple.com/account#MembershipDetailsCard';
export const API_KEY_DOCS = 'https://developer.apple.com/documentation/appstoreconnectapi/creating-api-keys-for-app-store-connect-api';
export const NEW_APP_DOCS = 'https://developer.apple.com/help/app-store-connect/create-an-app-record/add-a-new-app';

/** Where xcodebuild and altool look for keys by default, so a key saved here also works with them */
export const PRIVATE_KEYS_DIR = path.join(os.homedir(), '.appstoreconnect', 'private_keys');
/** What the fastlane lanes read: { key_id, issuer_id, key_filepath } */
export const KEY_INFO_FILE = path.join(os.homedir(), '.appstoreconnect', 'codify-api-key.json');

export interface ApiKey {
  issuerId: string;
  keyId: string;
  /** Path of the .p8 private key */
  keyPath: string;
}

export const KEY_ID_REGEX = /^[\dA-Z]{10}$/;
export const ISSUER_ID_REGEX = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/;

/** The key ID in an App Store Connect key file name: AuthKey_AB12CD34EF.p8 -> AB12CD34EF */
export function keyIdFromFileName(fileName: string): null | string {
  return fileName.match(/^AuthKey_([\dA-Z]{10})(?: \(\d+\))?\.p8$/)?.[1] ?? null;
}

/** The newest AuthKey_*.p8 in a folder listing, downloaded after `since` (ms). */
export function pickDownloadedKey(files: Array<{ modifiedMs: number; name: string }>, since: number): null | string {
  const keys = files
    .filter((f) => keyIdFromFileName(f.name) && f.modifiedMs >= since)
    .sort((a, b) => b.modifiedMs - a.modifiedMs);
  return keys[0]?.name ?? null;
}

export function keyFilePath(keyId: string): string {
  return path.join(PRIVATE_KEYS_DIR, `AuthKey_${keyId}.p8`);
}

/** Reads the key Codify saved, or null when there is none. */
export async function readSavedKey(): Promise<ApiKey | null> {
  try {
    const info = JSON.parse(await fs.readFile(KEY_INFO_FILE, 'utf8'));
    if (typeof info.key_id !== 'string' || typeof info.issuer_id !== 'string' || typeof info.key_filepath !== 'string') {
      return null;
    }

    await fs.access(info.key_filepath);
    return { issuerId: info.issuer_id, keyId: info.key_id, keyPath: info.key_filepath };
  } catch {
    return null;
  }
}

/** Contents of KEY_INFO_FILE */
export function keyInfoJson(key: ApiKey): string {
  return `${JSON.stringify({ issuer_id: key.issuerId, key_filepath: key.keyPath, key_id: key.keyId }, null, 2)}\n`;
}

/**
 * A signed token for one request batch. ES256 over the .p8 key, 15 minutes (Apple rejects more than 20).
 * https://developer.apple.com/documentation/appstoreconnectapi/generating-tokens-for-api-requests
 */
export function createToken(key: Pick<ApiKey, 'issuerId' | 'keyId'>, privateKeyPem: string, now = Date.now()): string {
  const iat = Math.floor(now / 1000);
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const input = `${encode({ alg: 'ES256', kid: key.keyId, typ: 'JWT' })}.${encode({ aud: 'appstoreconnect-v1', exp: iat + 900, iat, iss: key.issuerId })}`;
  // JWTs need the raw r||s signature, not the DER one Node makes by default
  const signature = crypto.sign('sha256', Buffer.from(input), { dsaEncoding: 'ieee-p1363', key: privateKeyPem });
  return `${input}.${signature.toString('base64url')}`;
}

export type CheckResult = 'ok' | 'unauthorized' | 'role-too-low' | 'unreachable';

export class AppStoreConnectClient {
  private token: { expires: number; value: string } | null = null;

  constructor(private readonly key: ApiKey, private readonly privateKeyPem: string) {}

  static async fromKey(key: ApiKey): Promise<AppStoreConnectClient> {
    return new AppStoreConnectClient(key, await fs.readFile(key.keyPath, 'utf8'));
  }

  /**
   * Checks the key: listing apps works for every role, bundle IDs need a team key with the Admin role (or the Account
   * Holder), which is also what Xcode needs to sign the app in the cloud.
   */
  async check(): Promise<CheckResult> {
    const apps = await this.request('GET', '/v1/apps?limit=1');
    if (apps.status === 0) return 'unreachable';
    if (apps.status === 401 || apps.status === 403) return 'unauthorized';
    if (!apps.ok) return 'unreachable';

    const bundleIds = await this.request('GET', '/v1/bundleIds?limit=1');
    if (bundleIds.status === 401 || bundleIds.status === 403) return 'role-too-low';
    return bundleIds.ok ? 'ok' : 'unreachable';
  }

  async findApp(bundleId: string): Promise<{ id: string; name: string } | null> {
    const { body, ok } = await this.request('GET', `/v1/apps?filter[bundleId]=${encodeURIComponent(bundleId)}&fields[apps]=name,bundleId`);
    if (!ok) {
      throw new Error(`App Store Connect didn't answer the app lookup for ${bundleId}: ${errorText(body)}`);
    }

    const app = matchByAttribute(body, 'bundleId', bundleId);
    return app ? { id: app.id, name: String(app.attributes?.name ?? '') } : null;
  }

  async findBundleId(identifier: string): Promise<{ id: string } | null> {
    const { body, ok } = await this.request('GET', `/v1/bundleIds?filter[identifier]=${encodeURIComponent(identifier)}&fields[bundleIds]=identifier`);
    if (!ok) {
      throw new Error(`App Store Connect didn't answer the bundle ID lookup for ${identifier}: ${errorText(body)}`);
    }

    const bundle = matchByAttribute(body, 'identifier', identifier);
    return bundle ? { id: bundle.id } : null;
  }

  async registerBundleId(identifier: string, name: string): Promise<void> {
    const { body, ok, status } = await this.request('POST', '/v1/bundleIds', {
      data: { attributes: { identifier, name, platform: 'IOS' }, type: 'bundleIds' },
    });
    // 409: registered by someone in the team in the meantime, or taken by another team
    if (!ok && status !== 409) {
      throw new Error(`App Store Connect didn't register the bundle ID ${identifier}: ${errorText(body)}`);
    }

    if (status === 409 && !(await this.findBundleId(identifier))) {
      throw new Error(`The bundle ID ${identifier} belongs to another Apple Developer team. Bundle IDs are unique across the App Store: pick another one (reverse domain style, e.g. com.yourname.${identifier.split('.').pop()}).`);
    }
  }

  private async request(method: 'GET' | 'POST', urlPath: string, body?: object): Promise<{ body: unknown; ok: boolean; status: number }> {
    if (!this.token || this.token.expires < Date.now() + 60_000) {
      this.token = { expires: Date.now() + 900_000, value: createToken(this.key, this.privateKeyPem) };
    }

    try {
      const response = await fetch(`${API_BASE}${urlPath}`, {
        body: body ? JSON.stringify(body) : undefined,
        headers: { Authorization: `Bearer ${this.token.value}`, 'Content-Type': 'application/json' },
        method,
      });
      const text = await response.text();
      return { body: text ? JSON.parse(text) : {}, ok: response.ok, status: response.status };
    } catch (error) {
      return { body: { errors: [{ detail: (error as Error).message }] }, ok: false, status: 0 };
    }
  }
}

interface Resource { attributes?: Record<string, unknown>; id: string }

/** Filters return prefix matches too (filter[identifier]=com.a matches com.a.b), so compare exactly. */
export function matchByAttribute(body: unknown, attribute: string, value: string): Resource | null {
  const data = (body as { data?: Resource[] })?.data ?? [];
  return data.find((item) => item.attributes?.[attribute] === value) ?? null;
}

/** The first error of an App Store Connect error response, for messages. */
export function errorText(body: unknown): string {
  const error = (body as { errors?: Array<{ code?: string; detail?: string; title?: string }> })?.errors?.[0];
  return error ? [error.title, error.detail].filter(Boolean).join(': ') || error.code || 'unknown error' : 'unknown error';
}

export async function listFiles(dir: string): Promise<Array<{ modifiedMs: number; name: string }>> {
  try {
    const names = await fs.readdir(dir);
    const stats = await Promise.all(names.map(async (name) => {
      try {
        return { modifiedMs: (await fs.stat(path.join(dir, name))).mtimeMs, name };
      } catch {
        return null;
      }
    }));
    return stats.filter((entry) => entry !== null);
  } catch {
    return [];
  }
}
