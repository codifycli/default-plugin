import { shellArg } from '../../utils/shell-escape.js';

export const FLUTTER_PLATFORMS = ['ios', 'android', 'web', 'macos', 'linux', 'windows'] as const;
export type FlutterPlatform = typeof FLUTTER_PLATFORMS[number];

/** Organization part of the IDs: com.yourname */
export const ORG_REGEX = /^[a-z][\da-z_]*(\.[a-z][\da-z_]*)*$/;

// Dart reserved words can't be package names: flutter create refuses them
const DART_KEYWORDS = new Set([
  'abstract', 'as', 'assert', 'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'default',
  'deferred', 'do', 'dynamic', 'else', 'enum', 'export', 'extends', 'extension', 'external', 'factory', 'false',
  'final', 'finally', 'for', 'function', 'get', 'if', 'implements', 'import', 'in', 'interface', 'is', 'late',
  'library', 'mixin', 'new', 'null', 'on', 'operator', 'part', 'required', 'rethrow', 'return', 'set', 'static',
  'super', 'switch', 'sync', 'this', 'throw', 'true', 'try', 'typedef', 'var', 'void', 'while', 'with', 'yield',
  'flutter', 'test',
]);

/** flutter create names the project after its folder: the name has to be a valid Dart package name. */
export function projectNameProblem(name: string): string | undefined {
  if (!/^[a-z][\d_a-z]*$/.test(name)) {
    return `the folder name "${name}" becomes the Dart package name, so it has to be lowercase letters, numbers and underscores, starting with a letter (e.g. notes or my_notes)`;
  }

  if (DART_KEYWORDS.has(name)) {
    return `"${name}" can't be a Dart package name: rename the folder (e.g. my_${name})`;
  }

  return undefined;
}

/**
 * The IDs flutter create gives the app: com.yourname.my_notes on Android, com.yourname.myNotes on iOS (bundle IDs
 * can't have underscores).
 */
export function flutterAppIds(org: string, name: string): { androidPackageName: string; iosBundleId: string } {
  const camel = name.replaceAll(/_+([\da-z])/g, (_, c: string) => c.toUpperCase());
  return { androidPackageName: `${org}.${name}`, iosBundleId: `${org}.${camel}` };
}

export function createCommand({ empty, name, org, platforms }: { empty?: boolean; name: string; org: string; platforms?: readonly FlutterPlatform[] }): string {
  return [
    'flutter create',
    `--org ${shellArg(org)}`,
    `--project-name ${shellArg(name)}`,
    ...(empty ? ['--empty'] : []),
    ...(platforms?.length ? [`--platforms ${shellArg(platforms.join(','))}`] : []),
    shellArg(name),
  ].join(' ');
}
