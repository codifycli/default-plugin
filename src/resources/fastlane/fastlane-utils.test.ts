import { describe, expect, it } from 'vitest';

import { LANE_REGEX, isRubyAtLeast, laneFolder } from './fastlane-utils.js';

describe('isRubyAtLeast', () => {
  it('compares versions', () => {
    expect(isRubyAtLeast('3.3.0')).toBe(true);
    expect(isRubyAtLeast('3.4.1')).toBe(true);
    expect(isRubyAtLeast('4.0.0')).toBe(true);
    expect(isRubyAtLeast('3.2.6')).toBe(false);
    expect(isRubyAtLeast('2.6.10')).toBe(false);
    expect(isRubyAtLeast('3.10.0', '3.9.0')).toBe(true);
  });
});

describe('lanes', () => {
  it('accepts lane names', () => {
    expect(LANE_REGEX.test('ios testflight')).toBe(true);
    expect(LANE_REGEX.test('android firebase')).toBe(true);
    expect(LANE_REGEX.test('beta')).toBe(true);
    expect(LANE_REGEX.test('ios testflight; rm -rf ~')).toBe(false);
    expect(LANE_REGEX.test('windows beta')).toBe(false);
  });

  it('finds the folder with fastlane in it', () => {
    const has = (folders: string[]) => (folder: string) => folders.includes(folder);
    expect(laneFolder('/p', 'ios testflight', has(['/p']))).toBe('/p');
    expect(laneFolder('/p', 'ios testflight', has(['/p/ios', '/p/android']))).toBe('/p/ios');
    expect(laneFolder('/p', 'android firebase', has(['/p/ios', '/p/android']))).toBe('/p/android');
    expect(laneFolder('/p', 'beta', has(['/p/ios']))).toBe('/p');
  });
});
