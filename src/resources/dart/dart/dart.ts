import { ExampleConfig } from '@codifycli/plugin-core';

import { MiseLanguage, MiseLanguageResource, versionFrom } from '../../../utils/mise-language.js';

const example: ExampleConfig = {
  title: 'Dart 3',
  description: 'Use the Dart 3 you have, else install the newest Dart 3 release with mise.',
  configs: [{ type: 'dart', version: '3' }],
};

export const DART: MiseLanguage = {
  id: 'dart',
  displayName: 'Dart',
  miseTool: 'dart',
  folder: 'dart/dart',
  command: 'dart',
  versionCommand: "dart --version",
  parseVersion: versionFrom(/Dart SDK version:\s*(\d+\.\d+(?:\.\d+)?)/),
  exampleVersion: '3.5',
  description: 'Makes sure the Dart SDK is installed. Uses the Dart you already have (Flutter includes one) when it fits, else installs it with mise.',
  keywords: ['dart-sdk', 'pub', 'flutter'],
  homepage: 'https://dart.dev',
  example1: example,
};

export class DartResource extends MiseLanguageResource {
  protected readonly language = DART;
}
