import { describe, expect, it } from 'vitest';

import {
  csrSubject,
  findIdentity,
  notarytoolAccount,
  parseHistoryResult,
  parseIdentities,
  pickDownloadedCertificate,
} from './notarization-utils.js';

const FIND_IDENTITY_OUTPUT = `
Policy: X.509 Basic
  Matching identities
  1) 4E1C2B3A4D5E6F708192A3B4C5D6E7F801234567 "Developer ID Application: Ada Lovelace (AB12CD34EF)"
  2) 1111111111111111111111111111111111111111 "Developer ID Installer: Ada Lovelace (AB12CD34EF)"
  3) 2222222222222222222222222222222222222222 "Apple Development: ada@example.com (ZZ99YY88XX)"
     3 valid identities found

Policy: Code Signing
  Matching identities
  1) 4E1C2B3A4D5E6F708192A3B4C5D6E7F801234567 "Developer ID Application: Ada Lovelace (AB12CD34EF)"
  2) 3333333333333333333333333333333333333333 "Developer ID Application: Analytical Engines Ltd (QW12ER34TY)"
     2 valid identities found
`;

describe('parseIdentities', () => {
  it('reads every identity once, with its type and team', () => {
    expect(parseIdentities(FIND_IDENTITY_OUTPUT)).toEqual([
      { hash: '4E1C2B3A4D5E6F708192A3B4C5D6E7F801234567', name: 'Developer ID Application: Ada Lovelace (AB12CD34EF)', type: 'application', teamId: 'AB12CD34EF' },
      { hash: '1111111111111111111111111111111111111111', name: 'Developer ID Installer: Ada Lovelace (AB12CD34EF)', type: 'installer', teamId: 'AB12CD34EF' },
      { hash: '2222222222222222222222222222222222222222', name: 'Apple Development: ada@example.com (ZZ99YY88XX)', type: null, teamId: 'ZZ99YY88XX' },
      { hash: '3333333333333333333333333333333333333333', name: 'Developer ID Application: Analytical Engines Ltd (QW12ER34TY)', type: 'application', teamId: 'QW12ER34TY' },
    ]);
  });

  it('returns nothing when there are no identities', () => {
    expect(parseIdentities('     0 valid identities found\n')).toEqual([]);
  });
});

describe('findIdentity', () => {
  const identities = parseIdentities(FIND_IDENTITY_OUTPUT);

  it('finds the first identity of a type', () => {
    expect(findIdentity(identities, 'application')?.teamId).toBe('AB12CD34EF');
  });

  it('filters by team', () => {
    expect(findIdentity(identities, 'application', 'QW12ER34TY')?.name).toContain('Analytical Engines');
    expect(findIdentity(identities, 'installer', 'QW12ER34TY')).toBeUndefined();
  });
});

describe('csrSubject', () => {
  it('builds the subject with and without an email', () => {
    expect(csrSubject('Ada Lovelace', 'ada@example.com')).toBe('/emailAddress=ada@example.com/CN=Ada Lovelace');
    expect(csrSubject('Ada Lovelace')).toBe('/CN=Ada Lovelace');
  });

  it('escapes slashes', () => {
    expect(csrSubject('A/B Corp')).toBe('/CN=A\\/B Corp');
  });
});

describe('pickDownloadedCertificate', () => {
  const since = 1000;

  it('prefers Apple\'s file name, newest first', () => {
    expect(pickDownloadedCertificate([
      { name: 'other.cer', modifiedMs: 3000 },
      { name: 'developerID_application.cer', modifiedMs: 1500 },
      { name: 'developerID_application (1).cer', modifiedMs: 2000 },
    ], 'application', since)).toBe('developerID_application (1).cer');
  });

  it('ignores files from before the prompt and other extensions', () => {
    expect(pickDownloadedCertificate([
      { name: 'developerID_application.cer', modifiedMs: 500 },
      { name: 'notes.txt', modifiedMs: 2000 },
    ], 'application', since)).toBeUndefined();
  });

  it('falls back to any new .cer', () => {
    expect(pickDownloadedCertificate([
      { name: 'renamed.cer', modifiedMs: 2000 },
      { name: 'developerID_application.cer', modifiedMs: 1500 },
    ], 'installer', since)).toBe('renamed.cer');
  });
});

describe('notarytool helpers', () => {
  it('builds the keychain account', () => {
    expect(notarytoolAccount('notarytool')).toBe('com.apple.gke.notary.tool.saved-creds.notarytool');
  });

  it('reads the history result', () => {
    expect(parseHistoryResult('{"history":[]}', true)).toBe('found');
    expect(parseHistoryResult('Error: No Keychain password item found for profile: notarytool', false)).toBe('missing');
    expect(parseHistoryResult('Error: HTTP status code: 401. Invalid credentials.', false)).toBe('invalid');
  });
});
