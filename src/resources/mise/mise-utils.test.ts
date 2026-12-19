import { Shell } from '@codifycli/plugin-core';
import { describe, expect, it } from 'vitest';

import {
  activationLine,
  activationShell,
  binaryCandidates,
  buildToolSpec,
  currentGlobalSpecs,
  formatSettingValue,
  globalConfigPath,
  hasActivation,
  hasMissingProjectTools,
  isTrusted,
  parseOutdatedKeywords,
  parsePathOutput,
  parseToolSpec,
  readSettings,
  readToolOptions,
  TOOL_NAME_REGEX,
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
    expect(parseToolSpec('github:BurntSushi/ripgrep@latest')).toEqual({ tool: 'github:BurntSushi/ripgrep', version: 'latest' });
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

const GLOBAL = '/home/u/.config/mise/config.toml';
const entry = (requested: string, installed = true, source = GLOBAL) => ({
  installed, requested_version: requested, source: { path: source, type: 'mise.toml' }, version: '1.0.0',
});

describe('currentGlobalSpecs', () => {
  // Trimmed output of `mise ls --global --json` (mise 2026.12)
  const ls = JSON.stringify({
    jq: [entry('1.7'), entry('1.7.1')],
    node: [entry('lts')],
    'npm:prettier': [entry('3')],
    python: [entry('3.12', false)],
    ruby: [{ installed: true, version: '3.3.0' }],
  });

  it('returns the requested versions, not the resolved ones', () => {
    expect(currentGlobalSpecs(ls, '{}')).toEqual(['jq@1.7', 'jq@1.7.1', 'node@lts', 'npm:prettier@3']);
  });

  it('leaves out latest and lts when a newer release is out, so the plan installs it', () => {
    const outdated = JSON.stringify({
      jq: { current: '1.7', latest: '1.8.2', requested: '1.7', source: { path: GLOBAL } },
      node: { current: '22.11.0', latest: '24.1.0', requested: 'lts', source: { path: GLOBAL } },
    });

    expect(currentGlobalSpecs(ls, outdated)).toEqual(['jq@1.7', 'jq@1.7.1', 'npm:prettier@3']);
  });

  it('handles empty and invalid output', () => {
    expect(currentGlobalSpecs('{}', '{}')).toEqual([]);
    expect(currentGlobalSpecs('', '')).toEqual([]);
    expect(currentGlobalSpecs('[]', 'mise ERROR offline')).toEqual([]);
  });
});

describe('parseOutdatedKeywords', () => {
  it('only counts keywords from the given config files', () => {
    const outdated = JSON.stringify({
      go: { requested: 'latest', source: { path: '/work/app/mise.toml' } },
      node: { requested: 'lts', source: { path: GLOBAL } },
      python: { requested: '3.12', source: { path: GLOBAL } },
    });

    expect(parseOutdatedKeywords(outdated, [GLOBAL])).toEqual(['node@lts']);
  });
});

describe('buildToolSpec', () => {
  it('adds options in brackets', () => {
    expect(buildToolSpec('node', 'lts')).toBe('node@lts');
    expect(buildToolSpec('node', 'lts', {})).toBe('node@lts');
    expect(buildToolSpec('github:BurntSushi/ripgrep', '14', { bin: 'rg' })).toBe('github:BurntSushi/ripgrep[bin=rg]@14');
    expect(buildToolSpec('python', '3.12', { a: '1', b: 'x' })).toBe('python[a=1,b=x]@3.12');
  });
});

describe('TOOL_NAME_REGEX', () => {
  it('accepts tool names without a version', () => {
    for (const tool of ['node', 'npm:prettier', 'npm:@antfu/ni', 'github:BurntSushi/ripgrep']) {
      expect(TOOL_NAME_REGEX.test(tool), tool).toBe(true);
    }

    for (const tool of ['node@', 'no de', 'node;ls', '']) {
      expect(TOOL_NAME_REGEX.test(tool), tool).toBe(false);
    }
  });
});

describe('readToolOptions', () => {
  const toml = `[tools]
"github:BurntSushi/ripgrep" = [{ version = "14", bin = "rg" }, { version = "15", bin = "rg" }]
python = { version = "3.12", virtualenv = ".venv" }
node = "lts"
jq = ["1.7", "1.8"]
`;

  it('reads the keys next to version', () => {
    expect(readToolOptions(toml, 'github:BurntSushi/ripgrep')).toEqual({ bin: 'rg' });
    expect(readToolOptions(toml, 'python')).toEqual({ virtualenv: '.venv' });
  });

  it('returns no options for plain versions, missing tools and broken files', () => {
    expect(readToolOptions(toml, 'node')).toEqual({});
    expect(readToolOptions(toml, 'jq')).toEqual({});
    expect(readToolOptions(toml, 'go')).toEqual({});
    expect(readToolOptions('not = [toml', 'node')).toEqual({});
  });
});

describe('readSettings', () => {
  it('flattens nested settings to dotted names', () => {
    const toml = `[tools]
node = "lts"

[settings]
experimental = true
jobs = 8
idiomatic_version_file_enable_tools = ["node", "python"]

[settings.python]
uv_venv_auto = true
`;

    expect(readSettings(toml)).toEqual({
      experimental: true,
      idiomatic_version_file_enable_tools: ['node', 'python'],
      jobs: 8,
      'python.uv_venv_auto': true,
    });
    expect(readSettings('[tools]\nnode = "lts"')).toEqual({});
    expect(readSettings('')).toEqual({});
  });

  it('formats values the way mise settings set takes them', () => {
    expect(formatSettingValue(true)).toBe('true');
    expect(formatSettingValue(8)).toBe('8');
    expect(formatSettingValue(['node', 'python'])).toBe('node,python');
  });
});

describe('globalConfigPath', () => {
  it('follows MISE_CONFIG_DIR and XDG_CONFIG_HOME', () => {
    expect(globalConfigPath({}, '/home/u')).toBe('/home/u/.config/mise/config.toml');
    expect(globalConfigPath({ XDG_CONFIG_HOME: '/x' }, '/home/u')).toBe('/x/mise/config.toml');
    expect(globalConfigPath({ MISE_CONFIG_DIR: '/m', XDG_CONFIG_HOME: '/x' }, '/home/u')).toBe('/m/config.toml');
  });
});

describe('mise-install helpers', () => {
  it('finds missing tools from the project config only', () => {
    const missing = JSON.stringify({
      go: [entry('latest', false, GLOBAL)],
      node: [entry('20', false, '/work/app/mise.toml')],
    });

    expect(hasMissingProjectTools(missing, '/work/app')).toBe(true);
    expect(hasMissingProjectTools(missing, '/work/other')).toBe(false);
    expect(hasMissingProjectTools(missing, '/work/ap')).toBe(false);
    expect(hasMissingProjectTools('{}', '/work/app')).toBe(false);
  });

  it('reads mise trust --show', () => {
    expect(isTrusted('/work/app: trusted')).toBe(true);
    expect(isTrusted('/work/app: untrusted')).toBe(false);
    expect(isTrusted('/work/app: trusted\n/work/app/.config: untrusted')).toBe(false);
    expect(isTrusted('mise No trusted config files found.')).toBe(false);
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

describe('hasMissingProjectTools', () => {
  const project = '/home/u/web-app';
  const json = JSON.stringify({ jq: [entry('1.8.0', false, `${project}/mise.toml`)] }, null, 2);

  it('finds a missing tool of the project', () => {
    expect(hasMissingProjectTools(json, project)).toBe(true);
    expect(hasMissingProjectTools(JSON.stringify({ jq: [entry('1.8.0', false)] }), project)).toBe(false);
  });

  // mise's shell hook prints warnings around the JSON when the shell starts in the project
  it('ignores the warnings mise prints around the JSON', () => {
    const output = `mise WARN  missing: jq@1.8.0\n~/web-app: trusted\nmise WARN  missing: jq@1.8.0\n${json}\n`;
    expect(hasMissingProjectTools(output, project)).toBe(true);
  });
});

describe('binaryCandidates', () => {
  it('lists the binary in every PATH folder, in order, once', () => {
    expect(binaryCandidates('mise', '/Users/u/.local/bin:/opt/homebrew/bin:/usr/bin:/opt/homebrew/bin', '/Users/u'))
      .toEqual(['/Users/u/.local/bin/mise', '/opt/homebrew/bin/mise', '/usr/bin/mise']);
  });

  it('expands ~ and skips empty and relative entries', () => {
    expect(binaryCandidates('mise', '~/.local/bin::.:bin:/usr/bin', '/home/u'))
      .toEqual(['/home/u/.local/bin/mise', '/usr/bin/mise']);
    expect(binaryCandidates('mise', '', '/home/u')).toEqual([]);
  });
});

describe('parsePathOutput', () => {
  it('takes the last line, after anything the shell RC printed', () => {
    expect(parsePathOutput('/a:/b\n')).toBe('/a:/b');
    expect(parsePathOutput('Welcome back!\n\n/a:/b\n')).toBe('/a:/b');
    expect(parsePathOutput('')).toBe('');
  });
});
