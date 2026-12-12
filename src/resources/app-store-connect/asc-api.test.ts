import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';

import {
  createToken,
  errorText,
  keyIdFromFileName,
  keyInfoJson,
  matchByAttribute,
  pickDownloadedKey,
} from './asc-api.js';

describe('createToken', () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const pem = privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();
  const decode = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString());

  it('makes an ES256 token App Store Connect accepts', () => {
    const now = Date.UTC(2026, 11, 12, 10, 0, 0);
    const token = createToken({ issuerId: '57246542-96fe-1a63-e053-0824d011072a', keyId: 'AB12CD34EF' }, pem, now);
    const [header, payload, signature] = token.split('.');

    expect(decode(header)).toEqual({ alg: 'ES256', kid: 'AB12CD34EF', typ: 'JWT' });
    expect(decode(payload)).toEqual({
      aud: 'appstoreconnect-v1',
      exp: now / 1000 + 900,
      iat: now / 1000,
      iss: '57246542-96fe-1a63-e053-0824d011072a',
    });

    // 64 bytes r||s, not DER
    const raw = Buffer.from(signature, 'base64url');
    expect(raw).toHaveLength(64);
    expect(crypto.verify('sha256', Buffer.from(`${header}.${payload}`), { dsaEncoding: 'ieee-p1363', key: publicKey }, raw)).toBe(true);
  });

  it('stays under the 20 minute limit', () => {
    const payload = JSON.parse(Buffer.from(createToken({ issuerId: 'x', keyId: 'AB12CD34EF' }, pem).split('.')[1], 'base64url').toString());
    expect(payload.exp - payload.iat).toBeLessThanOrEqual(1200);
  });
});

describe('downloaded keys', () => {
  it('reads the key ID from the file name', () => {
    expect(keyIdFromFileName('AuthKey_AB12CD34EF.p8')).toBe('AB12CD34EF');
    // Safari adds a number when the name is taken
    expect(keyIdFromFileName('AuthKey_AB12CD34EF (1).p8')).toBe('AB12CD34EF');
    expect(keyIdFromFileName('AuthKey_short.p8')).toBeNull();
    expect(keyIdFromFileName('notes.p8')).toBeNull();
  });

  it('picks the newest key downloaded since the prompt opened', () => {
    const files = [
      { modifiedMs: 100, name: 'AuthKey_OLDOLDOLD1.p8' },
      { modifiedMs: 2000, name: 'AuthKey_NEWNEWNEW1.p8' },
      { modifiedMs: 3000, name: 'AuthKey_NEWNEWNEW2.p8' },
      { modifiedMs: 4000, name: 'photo.png' },
    ];
    expect(pickDownloadedKey(files, 1000)).toBe('AuthKey_NEWNEWNEW2.p8');
    expect(pickDownloadedKey(files, 5000)).toBeNull();
  });

  it('writes what the fastlane lanes read', () => {
    expect(JSON.parse(keyInfoJson({ issuerId: 'i', keyId: 'AB12CD34EF', keyPath: '/k/AuthKey_AB12CD34EF.p8' }))).toEqual({
      issuer_id: 'i',
      key_filepath: '/k/AuthKey_AB12CD34EF.p8',
      key_id: 'AB12CD34EF',
    });
  });
});

describe('responses', () => {
  it('matches the exact identifier, not a prefix match', () => {
    const body = { data: [
      { attributes: { identifier: 'com.me.app.widget' }, id: '1' },
      { attributes: { identifier: 'com.me.app' }, id: '2' },
    ] };
    expect(matchByAttribute(body, 'identifier', 'com.me.app')?.id).toBe('2');
    expect(matchByAttribute(body, 'identifier', 'com.me')).toBeNull();
    expect(matchByAttribute({}, 'identifier', 'com.me')).toBeNull();
  });

  it('describes errors', () => {
    expect(errorText({ errors: [{ code: 'NOT_AUTHORIZED', detail: 'Provide a properly configured and signed bearer token', status: '401', title: 'Authentication credentials are missing or invalid.' }] }))
      .toBe('Authentication credentials are missing or invalid.: Provide a properly configured and signed bearer token');
    expect(errorText({ errors: [{ code: 'ENTITY_ERROR' }] })).toBe('ENTITY_ERROR');
    expect(errorText('nope')).toBe('unknown error');
  });
});
