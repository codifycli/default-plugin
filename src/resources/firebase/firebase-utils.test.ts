import { describe, expect, it } from 'vitest';

import {
  PACKAGE_NAME_REGEX,
  PROJECT_ID_REGEX,
  findAndroidApp,
  hasProject,
  isProjectIdTaken,
  isTermsOfServiceError,
  parseFirebaseJson,
  projectDisplayName,
} from './firebase-utils.js';

describe('firebase --json output', () => {
  const appsList = JSON.stringify({
    result: [
      { appId: '1:123:android:abc', displayName: 'JetNews', packageName: 'com.example.jetnews', platform: 'ANDROID' },
      { appId: '1:123:android:def', packageName: 'com.example.reply', platform: 'ANDROID' },
    ],
    status: 'success',
  }, null, 2);

  it('finds an Android app by package name', () => {
    expect(findAndroidApp(appsList, 'com.example.reply')?.appId).toBe('1:123:android:def');
    expect(findAndroidApp(appsList, 'com.example')).toBeNull();
  });

  it('skips what the shell printed first', () => {
    expect(findAndroidApp(`Welcome back!\n${appsList}`, 'com.example.jetnews')?.appId).toBe('1:123:android:abc');
  });

  it('treats errors and garbage as nothing found', () => {
    expect(findAndroidApp('{"status":"error","error":"Failed to authenticate, have you run firebase login?"}', 'a.b')).toBeNull();
    expect(findAndroidApp('command not found: firebase', 'a.b')).toBeNull();
    expect(parseFirebaseJson('{ nope')).toBeNull();
  });

  it('finds a project', () => {
    const list = '{"status":"success","result":[{"projectId":"my-notes-app","displayName":"My Notes"}]}';
    expect(hasProject(list, 'my-notes-app')).toBe(true);
    expect(hasProject(list, 'my-notes')).toBe(false);
  });
});

describe('errors', () => {
  it('recognizes the terms of service error', () => {
    expect(isTermsOfServiceError('Error: Failed to add Firebase to Google Cloud Platform project. ... your account has not accepted the Firebase Terms of Service. Please accept the Terms of Service in the Firebase console at https://console.firebase.google.com/?forceCheckTos=true')).toBe(true);
    expect(isTermsOfServiceError('Error: quota exceeded')).toBe(false);
  });

  it('recognizes a taken project ID', () => {
    expect(isProjectIdTaken('Error: Failed to create project because there is already a project with ID my-app.')).toBe(true);
    expect(isProjectIdTaken('Error: quota exceeded')).toBe(false);
  });
});

describe('names', () => {
  it('checks project IDs', () => {
    expect(PROJECT_ID_REGEX.test('my-notes-app')).toBe(true);
    expect(PROJECT_ID_REGEX.test('abc')).toBe(false);
    expect(PROJECT_ID_REGEX.test('1notes')).toBe(false);
    expect(PROJECT_ID_REGEX.test('notes-')).toBe(false);
    expect(PROJECT_ID_REGEX.test('My-Notes')).toBe(false);
  });

  it('checks package names', () => {
    expect(PACKAGE_NAME_REGEX.test('com.example.compose.jetchat')).toBe(true);
    expect(PACKAGE_NAME_REGEX.test('com.my_app.notes')).toBe(true);
    expect(PACKAGE_NAME_REGEX.test('notes')).toBe(false);
    expect(PACKAGE_NAME_REGEX.test('com.1app')).toBe(false);
  });

  it('makes a valid display name', () => {
    expect(projectDisplayName('my-notes-app')).toBe('my-notes-app');
    expect(projectDisplayName('my-notes-app', 'Notes')).toBe('Notes');
    expect(projectDisplayName('x', 'ab')).toBe('ab app');
    expect(projectDisplayName('x', 'a'.repeat(40))).toHaveLength(30);
  });
});
