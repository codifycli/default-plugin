import { describe, expect, it } from 'vitest';

import { parseConfig, parseEnv, updateConfig, updateEnv, updateMcpServer } from './hermes-files.js';

const CONFIG = `# Hermes Agent config
model:
  provider: openrouter # where requests go
  default: anthropic/claude-opus-4.6

terminal:
  backend: local
`;

describe('hermes config.yaml', () => {
  it('reads an empty or missing file as {}', () => {
    expect(parseConfig('')).toEqual({});
    expect(parseConfig('# only a comment\n')).toEqual({});
  });

  it('sets keys and keeps comments and other keys', () => {
    const result = updateConfig(CONFIG, { model: { provider: 'anthropic', default: 'claude-opus-4-6' }, timezone: 'Europe/Paris' });

    expect(parseConfig(result)).toEqual({
      model: { provider: 'anthropic', default: 'claude-opus-4-6' },
      terminal: { backend: 'local' },
      timezone: 'Europe/Paris',
    });
    expect(result).toContain('# Hermes Agent config');
  });

  it('removes keys', () => {
    expect(parseConfig(updateConfig(CONFIG, {}, ['terminal']))).toEqual({
      model: { provider: 'openrouter', default: 'anthropic/claude-opus-4.6' },
    });
  });

  it('writes into an empty file', () => {
    expect(parseConfig(updateConfig('', { timezone: 'UTC' }))).toEqual({ timezone: 'UTC' });
  });

  it('adds, changes and removes MCP servers', () => {
    let result = updateMcpServer(CONFIG, 'github', { command: 'npx', args: ['-y', '@modelcontextprotocol/server-github'] });
    result = updateMcpServer(result, 'docs', { url: 'https://example.com/mcp' });
    expect(parseConfig(result).mcp_servers).toEqual({
      github: { command: 'npx', args: ['-y', '@modelcontextprotocol/server-github'] },
      docs: { url: 'https://example.com/mcp' },
    });

    result = updateMcpServer(result, 'docs', { url: 'https://example.com/v2/mcp' });
    result = updateMcpServer(result, 'github', undefined);
    expect(parseConfig(result).mcp_servers).toEqual({ docs: { url: 'https://example.com/v2/mcp' } });
    expect(parseConfig(result).terminal).toEqual({ backend: 'local' });
  });

  it('refuses a broken file instead of overwriting it', () => {
    expect(() => updateConfig('model: [unclosed', { timezone: 'UTC' })).toThrow();
  });
});

describe('hermes .env', () => {
  it('parses variables, quotes and exports', () => {
    expect(parseEnv('# keys\nOPENROUTER_API_KEY=sk-or-1\nexport A="x y"\nB=\'z\'\n\nnot a line\n')).toEqual({
      OPENROUTER_API_KEY: 'sk-or-1',
      A: 'x y',
      B: 'z',
    });
  });

  it('changes variables in place and appends new ones', () => {
    const content = '# keys\nOPENROUTER_API_KEY=old\nOTHER=1\n';
    expect(updateEnv(content, { OPENROUTER_API_KEY: 'new', ANTHROPIC_API_KEY: 'sk ant' }))
      .toBe('# keys\nOPENROUTER_API_KEY=new\nOTHER=1\nANTHROPIC_API_KEY="sk ant"\n');
  });

  it('removes variables', () => {
    expect(updateEnv('A=1\nB=2\n', { A: undefined, C: undefined })).toBe('B=2\n');
    expect(updateEnv('A=1\n', { A: undefined })).toBe('');
  });

  it('round trips values with quotes and backslashes', () => {
    const value = String.raw`a "b" \c`;
    expect(parseEnv(updateEnv('', { A: value }))).toEqual({ A: value });
  });
});
