import { describe, expect, it } from 'vitest';

import { installArgs, normalizePackage, parseProfileList, stripSystem, toInstallable } from './nix-utils.js';

describe('nix helpers', () => {
  it('turns bare names into nixpkgs packages', () => {
    expect(toInstallable('ripgrep')).toBe('nixpkgs#ripgrep');
    expect(toInstallable('python3Packages.black')).toBe('nixpkgs#python3Packages.black');
    expect(toInstallable('github:numtide/treefmt#default')).toBe('github:numtide/treefmt#default');
  });

  it('compares packages with or without the nixpkgs prefix', () => {
    expect(normalizePackage('nixpkgs#ripgrep')).toBe('ripgrep');
    expect(normalizePackage('flake:nixpkgs#ripgrep')).toBe('ripgrep');
    expect(normalizePackage('ripgrep')).toBe('ripgrep');
    expect(normalizePackage('github:numtide/treefmt#default')).toBe('github:numtide/treefmt#default');
  });

  it('strips the system from attribute paths', () => {
    expect(stripSystem('legacyPackages.x86_64-linux.ripgrep')).toBe('ripgrep');
    expect(stripSystem('packages.aarch64-darwin.default')).toBe('default');
    expect(stripSystem('legacyPackages.aarch64-darwin.python3Packages.black')).toBe('python3Packages.black');
  });

  it('reads the version 3 profile list', () => {
    const json = JSON.stringify({
      version: 3,
      elements: {
        ripgrep: { active: true, attrPath: 'legacyPackages.x86_64-linux.ripgrep', originalUrl: 'flake:nixpkgs', storePaths: ['/nix/store/a-ripgrep'] },
        treefmt: { active: true, attrPath: 'packages.x86_64-linux.default', originalUrl: 'github:numtide/treefmt', storePaths: ['/nix/store/b'] },
        hello: { active: true, storePaths: ['/nix/store/c-hello'] },
      },
    });

    expect(parseProfileList(json)).toEqual([
      { name: 'ripgrep', id: 'ripgrep' },
      { name: 'treefmt', id: 'github:numtide/treefmt#default' },
    ]);
  });

  it('reads the older array profile list and skips warnings', () => {
    const json = 'warning: something\n' + JSON.stringify({
      version: 2,
      elements: [{ attrPath: 'legacyPackages.aarch64-darwin.jq', originalUrl: 'flake:nixpkgs', storePaths: ['/nix/store/x-jq'] }],
    });

    expect(parseProfileList(json)).toEqual([{ name: '/nix/store/x-jq', id: 'jq' }]);
    expect(parseProfileList('')).toEqual([]);
  });

  it('installs without systemd only on Linux systems that lack it', () => {
    expect(installArgs(false, false)).toEqual(['install', '--no-confirm']);
    expect(installArgs(true, true)).toEqual(['install', '--no-confirm']);
    expect(installArgs(true, false)).toEqual(['install', 'linux', '--init', 'none', '--no-confirm']);
  });
});
