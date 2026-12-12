import { ExampleConfig } from '@codifycli/plugin-core';

export const exampleTestFlightSetup: ExampleConfig = {
  title: 'Upload an iOS app to TestFlight',
  description: 'Sets up an App Store Connect API key, creates the app in App Store Connect, adds fastlane to the project and uploads a build to TestFlight.',
  configs: [
    { type: 'app-store-connect-api-key', os: ['macOS'] },
    { type: 'app-store-connect-app', bundleId: 'com.yourname.notes', appName: 'Notes by Yourname', os: ['macOS'] },
    {
      type: 'fastlane-project',
      directory: '~/projects/notes',
      ios: { bundleId: 'com.yourname.notes', teamId: 'AB12CD34EF', scheme: 'Notes' },
      os: ['macOS'],
    },
    { type: 'fastlane-lane', directory: '~/projects/notes', lane: 'ios testflight', os: ['macOS'] },
  ],
};
