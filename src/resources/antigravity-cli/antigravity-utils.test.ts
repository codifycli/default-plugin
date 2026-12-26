import { describe, expect, it } from 'vitest';

import { findMcpConfigPath, mcpConfigPaths, parseJsonObject, updateKeys, updateMcpServers } from './antigravity-utils.js';

describe('antigravity-cli utils', () => {
  it('replaces declared keys whole and keeps the others', () => {
    const file = { permissions: { allow: ['a'] }, modelProvider: 'gemini' };
    expect(updateKeys(file, { permissions: { deny: ['b'] } })).toEqual({ permissions: { deny: ['b'] }, modelProvider: 'gemini' });
    expect(updateKeys(file, {}, ['permissions'])).toEqual({ modelProvider: 'gemini' });
  });

  it('adds and removes MCP servers, keeping the user\'s own', () => {
    const file = { mcpServers: { mine: { command: 'my-server' } }, other: true };
    const added = updateMcpServers(file, { playwright: { command: 'npx', args: ['-y', '@playwright/mcp@latest'] } });
    expect(added).toEqual({
      mcpServers: { mine: { command: 'my-server' }, playwright: { command: 'npx', args: ['-y', '@playwright/mcp@latest'] } },
      other: true,
    });
    expect(updateMcpServers(added, {}, ['playwright'])).toEqual(file);
    expect(updateMcpServers({}, { x: { serverUrl: 'https://x' } })).toEqual({ mcpServers: { x: { serverUrl: 'https://x' } } });
  });

  it('parses JSON objects only', () => {
    expect(parseJsonObject('')).toEqual({});
    expect(parseJsonObject('[1]')).toEqual({});
    expect(parseJsonObject('{"a":1}')).toEqual({ a: 1 });
  });

  it('uses the older mcp_config.json only when it is the only one', async () => {
    const { current, legacy } = mcpConfigPaths('/home/ada');
    expect(current).toBe('/home/ada/.gemini/config/mcp_config.json');
    expect(await findMcpConfigPath(async () => false, '/home/ada')).toBe(current);
    expect(await findMcpConfigPath(async (f) => f === legacy, '/home/ada')).toBe(legacy);
    expect(await findMcpConfigPath(async () => true, '/home/ada')).toBe(current);
  });
});
