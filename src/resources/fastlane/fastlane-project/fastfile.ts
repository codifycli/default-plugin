/**
 * What fastlane-project writes: a Gemfile, a Pluginfile and a Fastfile, each with a block Codify manages. Text
 * outside the blocks is the user's and is never touched. Pure functions, so the generated Ruby is unit tested.
 */

export const BLOCK_START = '# >>> codify fastlane-project >>>';
export const BLOCK_END = '# <<< codify fastlane-project <<<';
const CONFIG_PREFIX = '# codify-config: ';

export const FIREBASE_PLUGIN = 'fastlane-plugin-firebase_app_distribution';
export const API_KEY_INFO = '~/.appstoreconnect/codify-api-key.json';
export const IOS_LANE = 'testflight';
export const ANDROID_LANE = 'firebase';

export interface IosLaneConfig {
  bundleId: string;
  /** Xcode project, relative to the folder that holds fastlane/ (e.g. "Notes.xcodeproj"). Found automatically when left out */
  project?: string;
  /** Scheme to build. Defaults to the project's name (Runner for Flutter) */
  scheme?: string;
  /** App target whose signing and bundle ID are set. Defaults to the scheme */
  target?: string;
  teamId: string;
}

export interface AndroidLaneConfig {
  buildType?: 'debug' | 'release';
  firebaseProjectId: string;
  /** Gradle module of the app. Defaults to app */
  gradleModule?: string;
  /** Firebase App Distribution group aliases to send builds to */
  groups?: string[];
  packageName: string;
  /** Emails of the people to send builds to */
  testers?: string[];
}

/** One folder with a fastlane/ folder in it, and the lanes it gets */
export interface FastlaneTarget {
  android?: AndroidLaneConfig;
  flutter: boolean;
  ios?: IosLaneConfig;
}

/** A single quoted Ruby string: nothing in it is interpolated. */
export function rubyString(value: string): string {
  return `'${value.replaceAll('\\', '\\\\').replaceAll("'", String.raw`\'`)}'`;
}

/** Adds the block, or replaces the one already in `content`. */
export function upsertBlock(content: string, block: string): string {
  const wrapped = `${BLOCK_START}\n${block.trimEnd()}\n${BLOCK_END}\n`;
  const start = content.indexOf(BLOCK_START);
  const end = content.indexOf(BLOCK_END);
  if (start !== -1 && end > start) {
    return content.slice(0, start) + wrapped + content.slice(end + BLOCK_END.length).replace(/^\n/, '');
  }

  const separator = content === '' || content.endsWith('\n\n') ? '' : content.endsWith('\n') ? '\n' : '\n\n';
  return `${content}${separator}${wrapped}`;
}

/** Removes the block. */
export function removeBlock(content: string): string {
  const start = content.indexOf(BLOCK_START);
  const end = content.indexOf(BLOCK_END);
  if (start === -1 || end < start) {
    return content;
  }

  return (content.slice(0, start) + content.slice(end + BLOCK_END.length).replace(/^\n/, '')).replace(/\n{3,}/g, '\n\n');
}

/** Text outside the block: the user's part. */
export function outsideBlock(content: string): string {
  return removeBlock(content);
}

/** The config the Fastfile block was written for, or null when there's no block. */
export function readBlockConfig(fastfile: string): FastlaneTarget | null {
  const start = fastfile.indexOf(BLOCK_START);
  if (start === -1) {
    return null;
  }

  const line = fastfile.slice(start).split('\n').find((l) => l.startsWith(CONFIG_PREFIX));
  try {
    return line ? JSON.parse(line.slice(CONFIG_PREFIX.length)) as FastlaneTarget : null;
  } catch {
    return null;
  }
}

export function gemfileBlock(gemfile: string): string {
  const user = outsideBlock(gemfile);
  const lines: string[] = [];
  if (!/^\s*gem\s+["']fastlane["']/m.test(user)) {
    lines.push('gem "fastlane"');
  }

  if (!/Pluginfile/.test(user)) {
    lines.push(
      'plugins_path = File.join(File.dirname(__FILE__), "fastlane", "Pluginfile")',
      'eval_gemfile(plugins_path) if File.exist?(plugins_path)',
    );
  }

  return lines.join('\n');
}

export const NEW_GEMFILE = 'source "https://rubygems.org"\n\n';

export function pluginfileBlock(pluginfile: string): string {
  const user = outsideBlock(pluginfile);
  return new RegExp(String.raw`gem\s+["']${FIREBASE_PLUGIN}["']`).test(user) ? '' : `gem "${FIREBASE_PLUGIN}"`;
}

export const NEW_FASTFILE = '# fastlane lanes: https://docs.fastlane.tools\n# Run one with `bundle exec fastlane <platform> <lane>`.\n\n';

/** Lane names Codify adds that the user's own Fastfile already defines. Two lanes with one name don't load. */
export function conflictingLanes(fastfile: string, target: FastlaneTarget): string[] {
  const user = outsideBlock(fastfile);
  return [target.ios ? IOS_LANE : null, target.android ? ANDROID_LANE : null]
    .filter((lane): lane is string => lane !== null)
    .filter((lane) => new RegExp(String.raw`lane\s*\(?\s*:${lane}\b`).test(user));
}

export function fastfileBlock(target: FastlaneTarget): string {
  return [
    '# Written by Codify. Edits inside this block are replaced on the next apply: add your own lanes outside it.',
    `${CONFIG_PREFIX}${JSON.stringify(target)}`,
    'require "json"',
    'require "shellwords"',
    ...(target.ios ? ['', iosLane(target.ios, target.flutter)] : []),
    ...(target.android ? ['', androidLane(target.android, target.flutter)] : []),
  ].join('\n');
}

/**
 * Builds with Xcode's cloud signing (the App Store Connect API key signs in for xcodebuild, no certificates or
 * profiles to manage), numbers the build after the last one on TestFlight, and uploads it.
 */
function iosLane(ios: IosLaneConfig, flutter: boolean): string {
  const scheme = ios.scheme ?? (flutter ? 'Runner' : null);
  const target = ios.target ?? scheme;
  const projectLine = flutter
    ? '    project = "Runner.xcodeproj"\n    workspace = "Runner.xcworkspace"'
    : [
      ios.project
        ? `    project = ${rubyString(ios.project)}`
        : '    project = Dir.glob("../*.xcodeproj").map { |p| File.basename(p) }.first',
      '    UI.user_error!("No Xcode project (.xcodeproj) in #{File.expand_path("..")}") unless project',
      '    workspace = Dir.glob("../*.xcworkspace").map { |p| File.basename(p) }.first',
    ].join('\n');

  return [
    'platform :ios do',
    '  desc "Build the app and upload it to TestFlight (Codify)"',
    `  lane :${IOS_LANE} do`,
    `    key = JSON.parse(File.read(File.expand_path(${rubyString(API_KEY_INFO)})))`,
    '    api_key = app_store_connect_api_key(key_id: key["key_id"], issuer_id: key["issuer_id"], key_filepath: key["key_filepath"])',
    projectLine,
    scheme ? `    scheme = ${rubyString(scheme)}` : '    scheme = File.basename(project, ".xcodeproj")',
    target ? `    target = ${rubyString(target)}` : '    target = scheme',
    '',
    '    # Every upload needs a higher build number than the ones already on TestFlight',
    `    build_number = latest_testflight_build_number(api_key: api_key, app_identifier: ${rubyString(ios.bundleId)}, initial_build_number: 0) + 1`,
    ...(flutter
      ? [
        '    # Flutter writes the version, build number and CocoaPods setup into the Xcode project',
        '    sh("cd ../.. && flutter build ios --release --config-only --no-codesign --build-number=#{build_number}")',
      ]
      : []),
    '',
    '    # Automatic signing with your team: Xcode creates the certificate and profile in the cloud with the API key',
    `    update_code_signing_settings(path: project, use_automatic_signing: true, team_id: ${rubyString(ios.teamId)}, bundle_identifier: ${rubyString(ios.bundleId)}, targets: [target])`,
    '    xcargs = [',
    '      "-allowProvisioningUpdates",',
    '      "-authenticationKeyPath", key["key_filepath"],',
    '      "-authenticationKeyID", key["key_id"],',
    '      "-authenticationKeyIssuerID", key["issuer_id"],',
    ...(flutter ? [] : ['      "CURRENT_PROJECT_VERSION=#{build_number}",']),
    '      # Standard HTTPS only, so TestFlight doesn\'t hold the build for the export compliance question',
    '      "INFOPLIST_KEY_ITSAppUsesNonExemptEncryption=NO",',
    '    ].shelljoin',
    '    build_app(',
    '      **(workspace ? { workspace: workspace } : { project: project }),',
    '      scheme: scheme,',
    '      destination: "generic/platform=iOS",',
    '      export_method: "app-store-connect",',
    '      xcargs: xcargs,',
    '      output_directory: "build/fastlane",',
    '    )',
    '    upload_to_testflight(api_key: api_key, skip_waiting_for_build_processing: true)',
    '  end',
    'end',
  ].join('\n');
}

/** Builds an APK and uploads it with Firebase App Distribution, which reuses the Firebase CLI login. */
function androidLane(android: AndroidLaneConfig, flutter: boolean): string {
  const buildType = android.buildType ?? (flutter ? 'release' : 'debug');
  const capitalized = buildType[0].toUpperCase() + buildType.slice(1);
  const module = android.gradleModule ?? 'app';
  const build = flutter
    ? [
      `    sh("cd ../.. && flutter build apk --${buildType}")`,
      `    apk = File.expand_path("../../build/app/outputs/flutter-apk/app-${buildType}.apk")`,
    ]
    : [
      `    gradle(task: ${rubyString(`:${module}:assemble${capitalized}`)}, project_dir: ".")`,
      `    apk = Dir.glob(File.expand_path(${rubyString(`../${module}/build/outputs/apk/${buildType}/*.apk`)})).max_by { |f| File.mtime(f) }`,
    ];

  return [
    'platform :android do',
    `  desc "Build ${buildType === 'debug' ? 'a debug' : 'a release'} APK and send it to your testers with Firebase App Distribution (Codify)"`,
    `  lane :${ANDROID_LANE} do`,
    ...build,
    '    UI.user_error!("The build made no APK") unless apk && File.exist?(apk)',
    '',
    '    # The Firebase app ID of the package, from the project firebase-app registered it in',
    '    begin',
    `      apps = JSON.parse(sh("firebase", "apps:list", "ANDROID", "--project", ${rubyString(android.firebaseProjectId)}, "--json", log: false))`,
    '    rescue Errno::ENOENT',
    '      UI.user_error!("The Firebase CLI (firebase) isn\'t installed or isn\'t on your PATH. Add the firebase-cli resource, or open a new terminal if you just installed it.")',
    '    end',
    `    app = (apps["result"] || []).find { |a| a["packageName"] == ${rubyString(android.packageName)} }`,
    `    UI.user_error!(${rubyString(`${android.packageName} isn't registered in the Firebase project ${android.firebaseProjectId}`)}) unless app`,
    '',
    '    # The last commit message, when the project is a Git repository',
    '    notes = `git log -1 --pretty=%s 2>/dev/null`.strip',
    '    firebase_app_distribution(',
    '      app: app["appId"],',
    '      android_artifact_type: "APK",',
    '      android_artifact_path: apk,',
    ...(android.testers?.length ? [`      testers: ${rubyString(android.testers.join(','))},`] : []),
    ...(android.groups?.length ? [`      groups: ${rubyString(android.groups.join(','))},`] : []),
    '      release_notes: notes.empty? ? "Uploaded with Codify" : notes,',
    '    )',
    '  end',
    'end',
  ].join('\n');
}

/** Folders that get a fastlane/ folder: the project itself, or ios/ and android/ for Flutter. */
export function fastlaneTargets(config: { android?: AndroidLaneConfig; flutter?: boolean; ios?: IosLaneConfig }): Array<{ subfolder: string; target: FastlaneTarget }> {
  const flutter = config.flutter ?? false;
  if (!flutter) {
    return [{ subfolder: '', target: { android: config.android, flutter, ios: config.ios } }];
  }

  return [
    ...(config.ios ? [{ subfolder: 'ios', target: { flutter, ios: config.ios } }] : []),
    ...(config.android ? [{ subfolder: 'android', target: { android: config.android, flutter } }] : []),
  ];
}

