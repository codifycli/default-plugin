import { describe, expect, it } from 'vitest';

import { checkPaths } from './path-resource.js';
import { expandWindowsEnv, isValidWindowsPathEntry, storedEntriesFor, windowsPathEntries } from './path-windows.js';

const env = { USERPROFILE: 'C:\\Users\\dev', LocalAppData: 'C:\\Users\\dev\\AppData\\Local' };

describe('path on Windows', () => {
  it('expands %NAME% references without case', () => {
    expect(expandWindowsEnv('%LOCALAPPDATA%\\bin', env)).toBe('C:\\Users\\dev\\AppData\\Local\\bin');
    expect(expandWindowsEnv('%MISSING%\\bin', env)).toBe('%MISSING%\\bin');
  });

  it('reports stored entries with the config\'s spelling', () => {
    expect(windowsPathEntries('%USERPROFILE%\\bin;C:\\Tools\\;C:\\Other', ['C:\\Users\\dev\\bin', 'c:\\tools'], env))
      .toEqual(['C:\\Users\\dev\\bin', 'c:\\tools', 'C:\\Other']);
  });

  it('finds the stored entry to remove', () => {
    expect(storedEntriesFor('%USERPROFILE%\\bin;C:\\Other', 'C:\\Users\\dev\\bin\\', env)).toEqual(['%USERPROFILE%\\bin']);
  });

  it('rejects directories that would split Path', () => {
    expect(isValidWindowsPathEntry('C:\\tools')).toBe(true);
    expect(isValidWindowsPathEntry('C:\\a;C:\\b')).toBe(false);
  });

  it('allows backslashes only on Windows', () => {
    const issues: unknown[] = [];
    const context = { addIssue: (issue: unknown) => issues.push(issue) } as never;
    checkPaths({ paths: ['C:\\tools'] }, context, true);
    expect(issues).toHaveLength(0);
    checkPaths({ paths: ['C:\\tools'] }, context, false);
    expect(issues).toHaveLength(1);
  });
});
