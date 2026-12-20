import { ExampleConfig } from '@codifycli/plugin-core';

import { MiseLanguage, MiseLanguageResource, versionFrom } from '../../../utils/mise-language.js';

const example: ExampleConfig = {
  title: 'Flutter 3',
  description: 'Use the Flutter 3 you have, else install the newest Flutter 3 release with mise.',
  configs: [{ type: 'flutter', version: '3' }],
};

export const FLUTTER: MiseLanguage = {
  id: 'flutter',
  displayName: 'Flutter',
  miseTool: 'flutter',
  folder: 'flutter/flutter',
  command: 'flutter',
  versionCommand: "flutter --version --no-version-check",
  parseVersion: versionFrom(/Flutter\s+(\d+\.\d+(?:\.\d+)?)/),
  exampleVersion: '3.24',
  description: 'Makes sure the Flutter SDK is installed. Uses the Flutter you already have when it fits, else installs it with mise.',
  keywords: ['dart', 'mobile', 'android', 'ios'],
  homepage: 'https://flutter.dev',
  example1: example,
};

export class FlutterResource extends MiseLanguageResource {
  protected readonly language = FLUTTER;
}
