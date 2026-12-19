import { describe, expect, it } from 'vitest';

import { parsePacmanMajor } from './linux-jdk.js';

describe('linux jdk', () => {
  it('reads the major version from pacman -Si', () => {
    expect(parsePacmanMajor('Repository      : extra\nName            : jdk-openjdk\nVersion         : 25.0.1.u8-1\n')).toBe(25);
    expect(parsePacmanMajor('Name            : jdk8-openjdk\nVersion         : 8.462.u08-1\n')).toBe(8);
    expect(parsePacmanMajor('Version         : 1:21.0.5.u11-1\n')).toBe(21);
    expect(parsePacmanMajor('error: package \'jdk99-openjdk\' was not found')).toBeUndefined();
  });
});
