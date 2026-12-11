import { ZodType } from 'zod';
import { describe, expect, it } from 'vitest';

import { UtmVmResource } from './utm-vm.js';

const schema = new UtmVmResource().getSettings().schema as ZodType;

function issues(config: Record<string, unknown>): string[] {
  const result = schema.safeParse(config);
  return result.success ? [] : result.error.issues.map((i) => i.path.join('.'));
}

describe('utm-vm schema rules', () => {
  it('accepts the three ways of creating a VM', () => {
    expect(issues({ vmName: 'Ubuntu', iso: 'https://example.com/ubuntu.iso', memory: 8192, running: true })).toEqual([]);
    expect(issues({ vmName: 'x86', backend: 'qemu', architecture: 'x86_64', iso: '~/x.iso' })).toEqual([]);
    expect(issues({
      vmName: 'macOS', guestOs: 'macOS', ipsw: '~/restore.ipsw',
      macosAccount: { username: 'admin', password: 'pw', remoteLogin: true },
    })).toEqual([]);
    expect(issues({ vmName: 'Debian', importFrom: 'https://example.com/debian.utm.zip', cpuCores: 2 })).toEqual([]);
  });

  it('creates Windows VMs with QEMU from an ISO', () => {
    expect(issues({ vmName: 'Windows 11', guestOs: 'windows', iso: '~/Downloads/Win11_Arm64.iso' })).toEqual([]);
    expect(issues({ vmName: 'w', guestOs: 'windows', iso: 'x.iso', backend: 'qemu', architecture: 'x86_64' })).toEqual([]);
    // architecture without backend is fine for Windows, which is always QEMU
    expect(issues({ vmName: 'w', guestOs: 'windows', iso: 'x.iso', architecture: 'x86_64' })).toEqual([]);
    expect(issues({ vmName: 'w', guestOs: 'windows' })).toEqual(['iso']);
    expect(issues({ vmName: 'w', guestOs: 'windows', iso: 'x.iso', backend: 'apple' })).toEqual(['backend']);
    expect(issues({ vmName: 'w', guestOs: 'windows', iso: 'x.iso', ipsw: 'y.ipsw' })).toEqual(['ipsw']);
  });

  it('needs the apple backend for macOS', () => {
    expect(issues({ vmName: 'a', guestOs: 'macOS', backend: 'qemu' })).toEqual(['backend']);
  });

  it('only takes an architecture for QEMU', () => {
    expect(issues({ vmName: 'a', architecture: 'x86_64' })).toEqual(['architecture']);
  });

  it('keeps Linux and macOS options apart', () => {
    expect(issues({ vmName: 'a', guestOs: 'macOS', iso: 'x.iso' })).toEqual(['iso']);
    expect(issues({ vmName: 'a', ipsw: 'x.ipsw' })).toEqual(['ipsw']);
    expect(issues({ vmName: 'a', macosAccount: { username: 'admin', password: 'pw' } })).toEqual(['macosAccount']);
  });

  it('rejects install options next to importFrom', () => {
    expect(issues({ vmName: 'a', importFrom: 'x.utm', iso: 'y.iso' })).toEqual(['importFrom']);
  });

  it('can\'t keep a VM off when it creates a macOS account', () => {
    expect(issues({
      vmName: 'a', guestOs: 'macOS', running: false, macosAccount: { username: 'admin', password: 'pw' },
    })).toEqual(['running']);
  });

  it('checks the numbers and the username', () => {
    expect(issues({ vmName: 'a', memory: 100 })).toEqual(['memory']);
    expect(issues({ vmName: 'a', cpuCores: 1.5 })).toEqual(['cpuCores']);
    expect(issues({ vmName: 'a', guestOs: 'macOS', macosAccount: { username: 'Bad Name', password: 'pw' } }))
      .toEqual(['macosAccount.username']);
  });
});
