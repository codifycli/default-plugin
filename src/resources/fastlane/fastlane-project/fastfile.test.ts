import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  BLOCK_END,
  BLOCK_START,
  FastlaneTarget,
  conflictingLanes,
  fastfileBlock,
  fastlaneTargets,
  gemfileBlock,
  pluginfileBlock,
  readBlockConfig,
  removeBlock,
  rubyString,
  upsertBlock,
} from './fastfile.js';

const ios = { bundleId: 'com.yourname.notes', scheme: 'Notes', teamId: 'AB12CD34EF' };
const android = { firebaseProjectId: 'yourname-notes', packageName: 'com.yourname.notes', testers: ['a@example.com', 'b@example.com'] };

/** Checks the generated Ruby parses, when Ruby is installed */
function rubySyntaxOk(source: string): boolean {
  try {
    execFileSync('ruby', ['--version'], { stdio: 'ignore' });
  } catch {
    return true;
  }

  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fastfile-')), 'Fastfile');
  fs.writeFileSync(file, source);
  execFileSync('ruby', ['-c', file], { stdio: 'pipe' });
  return true;
}

describe('rubyString', () => {
  it('makes single quoted strings that never interpolate', () => {
    expect(rubyString('com.a.b')).toBe("'com.a.b'");
    expect(rubyString("it's #{`rm -rf ~`}")).toBe(String.raw`'it\'s #{` + '`rm -rf ~`' + "}'");
    expect(rubyString(String.raw`a\'`)).toBe(String.raw`'a\\\''`);
  });
});

describe('managed blocks', () => {
  it('adds a block and replaces it later, leaving the rest alone', () => {
    const user = 'lane :mine do\nend\n';
    const once = upsertBlock(user, 'one');
    expect(once).toBe(`lane :mine do\nend\n\n${BLOCK_START}\none\n${BLOCK_END}\n`);

    const twice = upsertBlock(once, 'two');
    expect(twice).toBe(`lane :mine do\nend\n\n${BLOCK_START}\ntwo\n${BLOCK_END}\n`);
    expect(removeBlock(twice)).toBe(user + '\n');
  });

  it('writes into an empty file', () => {
    expect(upsertBlock('', 'x')).toBe(`${BLOCK_START}\nx\n${BLOCK_END}\n`);
  });

  it('reads back the config a block was written for', () => {
    const target: FastlaneTarget = { flutter: false, ios };
    expect(readBlockConfig(upsertBlock('', fastfileBlock(target)))).toEqual(target);
    expect(readBlockConfig('lane :x do\nend')).toBeNull();
  });
});

describe('Gemfile and Pluginfile', () => {
  it('adds fastlane and the Pluginfile to a new Gemfile', () => {
    expect(gemfileBlock('source "https://rubygems.org"\n')).toBe([
      'gem "fastlane"',
      'plugins_path = File.join(File.dirname(__FILE__), "fastlane", "Pluginfile")',
      'eval_gemfile(plugins_path) if File.exist?(plugins_path)',
    ].join('\n'));
  });

  it('doesn\'t add fastlane twice', () => {
    const gemfile = "source 'https://rubygems.org'\ngem 'fastlane', '~> 2.230'\nplugins_path = File.join(File.dirname(__FILE__), 'fastlane', 'Pluginfile')\neval_gemfile(plugins_path)\n";
    expect(gemfileBlock(gemfile)).toBe('');
  });

  it('adds the Firebase plugin unless it is there', () => {
    expect(pluginfileBlock('')).toBe('gem "fastlane-plugin-firebase_app_distribution"');
    expect(pluginfileBlock("gem 'fastlane-plugin-firebase_app_distribution'\n")).toBe('');
  });
});

describe('lanes', () => {
  it('writes a TestFlight lane with cloud signing', () => {
    const block = fastfileBlock({ flutter: false, ios });
    expect(block).toContain('lane :testflight do');
    expect(block).toContain("latest_testflight_build_number(api_key: api_key, app_identifier: 'com.yourname.notes', initial_build_number: 0) + 1");
    expect(block).toContain("update_code_signing_settings(path: project, use_automatic_signing: true, team_id: 'AB12CD34EF', bundle_identifier: 'com.yourname.notes', targets: [target])");
    expect(block).toContain('"-allowProvisioningUpdates",');
    expect(block).toContain('"CURRENT_PROJECT_VERSION=#{build_number}",');
    expect(block).toContain('export_method: "app-store-connect",');
    expect(block).toContain('upload_to_testflight(api_key: api_key, skip_waiting_for_build_processing: true)');
    expect(block).not.toContain('platform :android');
    expect(rubySyntaxOk(block)).toBe(true);
  });

  it('builds Flutter apps with flutter first', () => {
    const block = fastfileBlock({ flutter: true, ios: { bundleId: 'com.yourname.notes', teamId: 'AB12CD34EF' } });
    expect(block).toContain('flutter build ios --release --config-only --no-codesign --build-number=#{build_number}');
    expect(block).toContain('workspace = "Runner.xcworkspace"');
    expect(block).toContain("scheme = 'Runner'");
    // Flutter sets the build number itself
    expect(block).not.toContain('CURRENT_PROJECT_VERSION');
    expect(rubySyntaxOk(block)).toBe(true);
  });

  it('writes a Firebase App Distribution lane', () => {
    const block = fastfileBlock({ android, flutter: false });
    expect(block).toContain('lane :firebase do');
    expect(block).toContain("gradle(task: ':app:assembleDebug', project_dir: \".\")");
    expect(block).toContain('"firebase", "apps:list", "ANDROID", "--project", \'yourname-notes\'');
    expect(block).toContain("testers: 'a@example.com,b@example.com',");
    expect(block).not.toContain('groups:');
    expect(rubySyntaxOk(block)).toBe(true);
  });

  it('uses Flutter\'s release APK, signed with the debug key by flutter create', () => {
    const block = fastfileBlock({ android: { ...android, groups: ['qa'], testers: [] }, flutter: true });
    expect(block).toContain('sh("cd ../.. && flutter build apk --release")');
    expect(block).toContain('../../build/app/outputs/flutter-apk/app-release.apk');
    expect(block).toContain("groups: 'qa',");
    expect(block).not.toContain('testers:');
    expect(rubySyntaxOk(block)).toBe(true);
  });

  it('writes both lanes into one Fastfile that Ruby parses', () => {
    expect(rubySyntaxOk(upsertBlock('default_platform(:ios)\n', fastfileBlock({ android, flutter: false, ios })))).toBe(true);
  });

  it('finds lanes the user already has with the same name', () => {
    const fastfile = upsertBlock('platform :ios do\n  lane :testflight do\n  end\nend\n', fastfileBlock({ flutter: false, ios }));
    expect(conflictingLanes(fastfile, { flutter: false, ios })).toEqual(['testflight']);
    expect(conflictingLanes(fastfile, { android, flutter: false })).toEqual([]);
  });
});

describe('fastlaneTargets', () => {
  it('puts everything in the project for native apps', () => {
    expect(fastlaneTargets({ ios })).toEqual([{ subfolder: '', target: { android: undefined, flutter: false, ios } }]);
  });

  it('uses ios/ and android/ for Flutter', () => {
    expect(fastlaneTargets({ android, flutter: true, ios }).map((t) => t.subfolder)).toEqual(['ios', 'android']);
    expect(fastlaneTargets({ android, flutter: true }).map((t) => t.subfolder)).toEqual(['android']);
  });
});
