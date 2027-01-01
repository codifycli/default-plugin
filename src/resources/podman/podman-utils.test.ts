import { describe, expect, it } from 'vitest';

import { changedSettings, initCommand, machineFlags, parseMachineInspect } from './podman-utils.js';

const INSPECT = `[
     {
          "ConfigDir": { "Path": "/Users/ada/.config/containers/podman/machine/applehv" },
          "Created": "2026-12-31T10:00:00Z",
          "Name": "podman-machine-default",
          "Resources": { "CPUs": 4, "DiskSize": 100, "Memory": 4096, "USBs": [] },
          "Rootful": false,
          "State": "running",
          "UserModeNetworking": true
     }
]`;

describe('podman helpers', () => {
  it('reads the machine from podman machine inspect', () => {
    expect(parseMachineInspect(INSPECT)).toEqual({ running: true, cpus: 4, memory: 4096, diskSize: 100, rootful: false });
    expect(parseMachineInspect(`Warning: something\n${INSPECT.replace('"running"', '"stopped"')}`)).toMatchObject({ running: false });
    expect(parseMachineInspect('[]')).toBeNull();
    expect(parseMachineInspect('Error: podman-machine-default: VM does not exist')).toBeNull();
    expect(parseMachineInspect('[{"Name": "x"}]')).toEqual({ running: false, cpus: undefined, memory: undefined, diskSize: undefined, rootful: undefined });
  });

  it('builds the flags of podman machine init and set', () => {
    expect(machineFlags({ cpus: 4, memory: 8192, diskSize: 100, rootful: true })).toEqual(['--cpus 4', '--memory 8192', '--disk-size 100', '--rootful=true']);
    expect(machineFlags({})).toEqual([]);
    expect(initCommand({ memory: 4096 })).toBe('podman machine init --now --memory 4096');
    expect(initCommand({})).toBe('podman machine init --now');
  });

  it('finds the settings that changed', () => {
    const current = { cpus: 4, memory: 4096, diskSize: 100, rootful: false };
    expect(changedSettings({ cpus: 4, memory: 8192 }, current)).toEqual({ memory: 8192 });
    expect(changedSettings({ rootful: true, diskSize: 120 }, current)).toEqual({ rootful: true, diskSize: 120 });
    expect(changedSettings({}, current)).toEqual({});
  });
});
