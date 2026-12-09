import { Shell } from '@codifycli/plugin-core';
import { describe, expect, it } from 'vitest';

import {
  activationLine,
  activationShell,
  hasActivation,
  parseGlobalTools,
  parseToolSpec,
  TOOL_SPEC_REGEX,
  versionsOfTool,
} from './mise-utils.js';

describe('parseToolSpec', () => {
  it('splits registry tools', () => {
    expect(parseToolSpec('node@lts')).toEqual({ tool: 'node', version: 'lts' });
    expect(parseToolSpec('python@3.12')).toEqual({ tool: 'python', version: '3.12' });
  });

  it('splits backend identifiers and scoped npm packages on the last @', () => {
    expect(parseToolSpec('npm:prettier@3')).toEqual({ tool: 'npm:prettier', version: '3' });
    expect(parseToolSpec('npm:@antfu/ni@0.21')).toEqual({ tool: 'npm:@antfu/ni', version: '0.21' });
    expect(parseToolSpec('ubi:BurntSushi/ripgrep@latest')).toEqual({ tool: 'ubi:BurntSushi/ripgrep', version: 'latest' });
  });

  it('rejects specs without a version', () => {
    expect(parseToolSpec('node')).toBeNull();
    expect(parseToolSpec('node@')).toBeNull();
    expect(parseToolSpec('@lts')).toBeNull();
  });
});

describe('TOOL_SPEC_REGEX', () => {
  it('accepts what mise use takes', () => {
    for (const spec of ['node@lts', 'python@3.12.4', 'npm:prettier@3', 'npm:@antfu/ni@0.21', 'go@prefix:1.22', 'java@temurin-21']) {
      expect(TOOL_SPEC_REGEX.test(spec), spec).toBe(true);
    }
  });

  it('rejects missing versions and shell characters', () => {
    for (const spec of ['node', 'node@', '@lts', 'node@lts; rm -rf ~', 'node@$(whoami)', 'no de@1']) {
      expect(TOOL_SPEC_REGEX.test(spec), spec).toBe(false);
    }
  });
});

describe('versionsOfTool', () => {
  it('returns every spec of the tool in order', () => {
    const specs = ['python@3.13', 'node@lts', 'python@3.12', 'npm:python@1'];
    expect(versionsOfTool(specs, 'python')).toEqual(['python@3.13', 'python@3.12']);
    expect(versionsOfTool(specs, 'go')).toEqual([]);
  });
});

describe('parseGlobalTools', () => {
  // Trimmed output of `mise ls --global --json` (mise 2026.12)
  const output = JSON.stringify({
    jq: [
      { installed: true, requested_version: '1.7', version: '1.7' },
      { installed: true, requested_version: '1.7.1', version: '1.7.1' },
    ],
    node: [
      { installed: true, requested_version: 'lts', version: '26.15.0' },
    ],
    'npm:prettier': [
      { installed: true, requested_version: '3', version: '3.10.2' },
    ],
    python: [
      { installed: false, requested_version: '3.12', version: '3.12.8' },
    ],
    ruby: [
      { installed: true, version: '3.3.0' },
    ],
  });

  it('returns the requested versions, not the resolved ones', () => {
    expect(parseGlobalTools(output)).toEqual(['jq@1.7', 'jq@1.7.1', 'node@lts', 'npm:prettier@3']);
  });

  it('handles empty and invalid output', () => {
    expect(parseGlobalTools('{}')).toEqual([]);
    expect(parseGlobalTools('')).toEqual([]);
    expect(parseGlobalTools('[]')).toEqual([]);
    expect(parseGlobalTools('mise ERROR something')).toEqual([]);
  });
});

describe('activation', () => {
  it('picks the shell to activate in', () => {
    expect(activationShell(Shell.ZSH, false)).toBe('zsh');
    expect(activationShell(Shell.BASH, true)).toBe('bash');
    expect(activationShell(undefined, true)).toBe('zsh');
    expect(activationShell(Shell.FISH, false)).toBe('bash');
  });

  it('builds the activation line', () => {
    expect(activationLine('zsh')).toBe('eval "$(mise activate zsh)"');
  });

  it('finds existing activation lines', () => {
    expect(hasActivation('export A=1\neval "$(mise activate zsh)"\n')).toBe(true);
    expect(hasActivation('eval "$(~/.local/bin/mise activate bash --shims)"')).toBe(true);
    expect(hasActivation('# eval "$(mise activate zsh)"\nexport B=2')).toBe(false);
    expect(hasActivation('alias m=mise')).toBe(false);
  });
});
