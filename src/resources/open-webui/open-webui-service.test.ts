import { describe, expect, it } from 'vitest';

import { buildLaunchAgentPlist, buildSystemdUnit, parsePort } from './open-webui-service.js';

const options = {
  bin: '/Users/me/.local/bin/open-webui',
  port: 3000,
  dataDir: '/Users/me/.open-webui',
  logFile: '/Users/me/.open-webui/open-webui.log',
};

describe('buildLaunchAgentPlist', () => {
  const plist = buildLaunchAgentPlist(options);

  it('runs open-webui serve on localhost with the port', () => {
    expect(plist).toContain('<string>/Users/me/.local/bin/open-webui</string>\n    <string>serve</string>\n    <string>--host</string>\n    <string>127.0.0.1</string>\n    <string>--port</string>\n    <string>3000</string>');
  });

  it('keeps data outside the Python package and points at Ollama', () => {
    expect(plist).toContain('<key>DATA_DIR</key>\n    <string>/Users/me/.open-webui</string>');
    expect(plist).toContain('<key>OLLAMA_BASE_URL</key>\n    <string>http://127.0.0.1:11434</string>');
  });

  it('runs in the data folder, where open-webui writes its secret key', () => {
    expect(plist).toContain('<key>WorkingDirectory</key>\n  <string>/Users/me/.open-webui</string>');
  });

  it('starts at login and restarts', () => {
    expect(plist).toContain('<key>RunAtLoad</key>\n  <true/>');
    expect(plist).toContain('<key>KeepAlive</key>\n  <true/>');
  });
});

describe('buildSystemdUnit', () => {
  it('writes the command, environment and install target', () => {
    const unit = buildSystemdUnit({ ...options, bin: '/home/me/.local/bin/open-webui', dataDir: '/home/me/.open-webui' });
    expect(unit).toContain('ExecStart=/home/me/.local/bin/open-webui serve --host 127.0.0.1 --port 3000');
    expect(unit).toContain('Environment="DATA_DIR=/home/me/.open-webui"');
    expect(unit).toContain('WorkingDirectory=/home/me/.open-webui');
    expect(unit).toContain('WantedBy=default.target');
  });
});

describe('parsePort', () => {
  it('reads the port from both service files', () => {
    expect(parsePort(buildLaunchAgentPlist(options))).toBe(3000);
    expect(parsePort(buildSystemdUnit(options))).toBe(3000);
  });

  it('returns undefined when there is none', () => {
    expect(parsePort('[Service]\nExecStart=/bin/true')).toBeUndefined();
  });
});
