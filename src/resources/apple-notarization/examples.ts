import { ExampleConfig } from '@codifycli/plugin-core';

export const exampleNotarizationSetup: ExampleConfig = {
  title: 'Sign and notarize Mac apps',
  description: 'Gets the Developer ID certificate that signs your app and saves the notarytool credentials that send it to Apple.',
  configs: [
    { type: 'xcode-tools', os: ['macOS'] },
    { type: 'developer-id-certificate', certificateType: 'application', teamId: 'AB12CD34EF', os: ['macOS'] },
    { type: 'notarytool-profile', profile: 'notarytool', appleId: 'ada@example.com', teamId: 'AB12CD34EF', os: ['macOS'] },
  ],
};
