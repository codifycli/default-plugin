import { describe, expect, it } from 'vitest';

import { createCommand, flutterAppIds, projectNameProblem } from './flutter-app-utils.js';

describe('flutter-app', () => {
  it('checks the folder name is a Dart package name', () => {
    expect(projectNameProblem('notes')).toBeUndefined();
    expect(projectNameProblem('my_notes2')).toBeUndefined();
    expect(projectNameProblem('my-notes')).toContain('lowercase letters, numbers and underscores');
    expect(projectNameProblem('Notes')).toBeDefined();
    expect(projectNameProblem('class')).toContain('my_class');
  });

  it('knows the IDs flutter create gives the app', () => {
    expect(flutterAppIds('com.yourname', 'notes')).toEqual({ androidPackageName: 'com.yourname.notes', iosBundleId: 'com.yourname.notes' });
    expect(flutterAppIds('com.yourname', 'my_notes')).toEqual({ androidPackageName: 'com.yourname.my_notes', iosBundleId: 'com.yourname.myNotes' });
  });

  it('answers every question with a flag', () => {
    expect(createCommand({ name: 'notes', org: 'com.yourname' })).toBe("flutter create --org 'com.yourname' --project-name 'notes' 'notes'");
    expect(createCommand({ empty: true, name: 'notes', org: 'com.yourname', platforms: ['ios', 'android'] }))
      .toBe("flutter create --org 'com.yourname' --project-name 'notes' --empty --platforms 'ios,android' 'notes'");
  });
});
