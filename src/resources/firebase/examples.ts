import { ExampleConfig } from '@codifycli/plugin-core';

export const exampleFirebaseDistribution: ExampleConfig = {
  title: 'Send an Android app to testers',
  description: 'Logs in to Firebase, creates a project and registers the app, adds fastlane to the project and uploads a build to Firebase App Distribution for your testers.',
  configs: [
    { type: 'firebase-cli' },
    { type: 'firebase-auth' },
    { type: 'firebase-app', projectId: 'yourname-notes', androidPackageName: 'com.yourname.notes' },
    {
      type: 'fastlane-project',
      directory: '~/projects/notes',
      android: { firebaseProjectId: 'yourname-notes', packageName: 'com.yourname.notes', testers: ['you@example.com'] },
    },
    { type: 'fastlane-lane', directory: '~/projects/notes', lane: 'android firebase' },
  ],
};
