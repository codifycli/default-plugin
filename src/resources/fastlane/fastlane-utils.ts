import { SpawnStatus, getPty } from '@codifycli/plugin-core';

/** fastlane 2.230 and newer need Ruby 3.3 (https://docs.fastlane.tools/getting-started/ios/setup/) */
export const MINIMUM_RUBY = '3.3.0';

/** Whether `version` (e.g. "3.4.1") is at least `minimum`. */
export function isRubyAtLeast(version: string, minimum = MINIMUM_RUBY): boolean {
  const parse = (v: string) => v.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const [a, b] = [parse(version), parse(minimum)];
  for (let i = 0; i < 3; i++) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  }

  return true;
}

export const RUBY_HINT = 'Install a newer Ruby with the rbenv resource ({ "type": "rbenv", "rubyVersions": ["latest"], "global": "latest" }) and apply again.';

/** Fails with a hint when the Ruby the shell startup file sets up is missing or too old for fastlane. */
export async function assertRubyForFastlane(cwd?: string): Promise<void> {
  const { data, status } = await getPty().spawnSafe('ruby -e \'print RUBY_VERSION\'', { cwd, interactive: true });
  const version = data.trim().split(/\s+/).pop() ?? '';
  if (status !== SpawnStatus.SUCCESS || !/^\d+\.\d+/.test(version)) {
    throw new Error(`fastlane needs Ruby ${MINIMUM_RUBY} or newer, and no Ruby was found. ${RUBY_HINT}`);
  }

  if (!isRubyAtLeast(version)) {
    throw new Error(`fastlane needs Ruby ${MINIMUM_RUBY} or newer, and ${cwd ? `${cwd} uses` : 'the shell uses'} Ruby ${version}${version.startsWith('2.6') ? ' (the one that comes with macOS)' : ''}. ${RUBY_HINT}`);
  }
}

/** Environment for fastlane runs nobody watches: no update checks or changelogs, and the UTF-8 locale it needs. */
export const FASTLANE_ENV: Record<string, string> = {
  FASTLANE_HIDE_CHANGELOG: '1',
  FASTLANE_HIDE_PLUGINS_TABLE: '1',
  FASTLANE_SKIP_DOCS: '1',
  FASTLANE_SKIP_UPDATE_CHECK: '1',
  LANG: 'en_US.UTF-8',
  LC_ALL: 'en_US.UTF-8',
  SKIP_SLOW_FASTLANE_WARNING: '1',
};

/** "ios testflight" or "beta": an optional platform, then the lane */
export const LANE_REGEX = /^(?:(?:ios|android|mac) )?[a-z_]\w*$/;

/**
 * The folder to run a lane in: the project when it has fastlane/, else its ios/ or android/ folder for a lane of that
 * platform (Flutter and React Native keep fastlane there).
 */
export function laneFolder(directory: string, lane: string, hasFastlaneDir: (folder: string) => boolean): string {
  if (hasFastlaneDir(directory)) {
    return directory;
  }

  const platform = lane.split(' ')[0];
  if ((platform === 'ios' || platform === 'android') && hasFastlaneDir(`${directory}/${platform}`)) {
    return `${directory}/${platform}`;
  }

  return directory;
}
