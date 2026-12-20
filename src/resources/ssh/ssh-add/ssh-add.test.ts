import { describe, expect, it } from 'vitest';

import { START_WINDOWS_AGENT, WINDOWS_AGENT_STATUS, sshAddBinary } from './ssh-add.js';

describe('ssh-add on Windows', () => {
  it('runs the ssh-add of Windows\' OpenSSH from the Path', () => {
    expect(sshAddBinary(true)).toBe('ssh-add');
    expect(sshAddBinary(false)).toBe('/usr/bin/ssh-add');
  });

  it('reads and starts the agent service', () => {
    expect(WINDOWS_AGENT_STATUS).toBe('(Get-Service -Name ssh-agent -ErrorAction SilentlyContinue).Status');
    expect(START_WINDOWS_AGENT).toBe('Set-Service -Name ssh-agent -StartupType Automatic; Start-Service -Name ssh-agent');
  });
});
