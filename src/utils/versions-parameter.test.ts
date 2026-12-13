import { Plan } from '@codifycli/plugin-core';
import { describe, expect, it } from 'vitest';

import { matchVersionPrefix, newestVersion, parseNodeReleaseList, VersionAlias } from './version-aliases.js';
import { GlobalVersionParameter } from './global-version-parameter.js';
import { VersionsParameter } from './versions-parameter.js';

type FakeConfig = { versions?: string[] };

/** In-memory version manager so the base class logic can be tested without spawning anything. */
class FakeVersionsParameter extends VersionsParameter<FakeConfig> {
  protected readonly supportedAliases = ['latest', 'lts'] as const;
  installs: string[] = [];
  uninstalls: string[] = [];

  constructor(public installed: string[], public remote: Record<VersionAlias, null | string>) {
    super('versions');
  }

  protected async listInstalled() { return [...this.installed]; }
  protected async matchInstalled(desired: string, installed: string[]) { return matchVersionPrefix(desired, installed); }
  protected async resolveAlias(alias: VersionAlias, installed: string[]) {
    return this.remote[alias] ?? (alias === 'latest' ? newestVersion(installed) : null);
  }
  protected async installVersion(version: string) { this.installs.push(version); this.installed.push(version); }
  protected async uninstallVersion(version: string) { this.uninstalls.push(version); }
}

function plan(desired: string[] | null, current: string[] | null = null): Plan<FakeConfig> {
  return {
    desiredConfig: desired ? { versions: desired } : null,
    currentConfig: current ? { versions: current } : null,
  } as unknown as Plan<FakeConfig>;
}

describe('VersionsParameter', () => {
  it('reports installed versions as they are and gives plugin-core the newest releases', async () => {
    // plugin-core labels them with the config's wording (lts, >=22.12, current) using these hooks
    const p = new FakeVersionsParameter(['22.11.0', '24.11.1', '25.2.1'], { latest: '25.2.1', lts: '24.11.1' });
    expect(await p.refresh(['22', 'lts', 'latest'], {})).toEqual(['22.11.0', '24.11.1', '25.2.1']);

    const settings = p.getSettings();
    expect(await settings.latest!({})).toBe('25.2.1');
    expect(typeof settings.lts === 'function' && await settings.lts({})).toBe('24.11.1');
  });

  it('returns concrete versions for import', async () => {
    const p = new FakeVersionsParameter(['22.11.0', '25.2.1'], { latest: '25.2.1', lts: null });
    expect(await p.refresh(null, {})).toEqual(['22.11.0', '25.2.1']);
  });

  it('installs the concrete release when a keyword reaches it (the plan could not look it up)', async () => {
    const p = new FakeVersionsParameter(['25.2.1'], { latest: '26.0.0', lts: null });
    await p.addItem('latest', plan(['latest']));
    expect(p.installs).toEqual(['26.0.0']);
  });

  it('never passes a keyword to install', async () => {
    const p = new FakeVersionsParameter([], { latest: null, lts: null });
    await expect(p.addItem('lts', plan(['lts']))).rejects.toThrow('Unable to resolve "lts"');
    expect(p.installs).toEqual([]);
  });

  it('uninstalls the concrete version a keyword points to', async () => {
    const p = new FakeVersionsParameter(['24.11.1', '25.2.1'], { latest: '25.2.1', lts: '24.11.1' });
    await p.removeItem('lts', plan(['latest'], ['lts', 'latest']));
    expect(p.uninstalls).toEqual(['24.11.1']);
  });

  it('keeps a version that another entry still needs', async () => {
    const p = new FakeVersionsParameter(['25.2.1'], { latest: '25.2.1', lts: '25.2.1' });
    await p.removeItem('latest', plan(['lts'], ['latest', 'lts']));
    await p.removeItem('25', plan(['latest'], ['25', 'latest']));
    expect(p.uninstalls).toEqual([]);
  });

  it('uninstalls everything on destroy', async () => {
    const p = new FakeVersionsParameter(['25.2.1'], { latest: '25.2.1', lts: null });
    await p.removeItem('latest', plan(null, ['latest']));
    expect(p.uninstalls).toEqual(['25.2.1']);
  });

  it('resolves keywords for sibling parameters', async () => {
    const p = new FakeVersionsParameter(['24.11.1'], { latest: '25.2.1', lts: '24.11.1' });
    expect(await p.resolveKeyword('lts', {})).toBe('24.11.1');
    expect(await p.resolveKeyword('20', {})).toBe('20');
  });
});

describe('VersionsParameter: current and ranges', () => {
  it('current is met by any installed version and installs the LTS only when nothing is', async () => {
    const p = new FakeVersionsParameter(['20.11.1'], { latest: '25.2.1', lts: '24.11.1' });
    await p.addItem('current', plan(['current']));
    expect(p.installs).toEqual([]);

    const empty = new FakeVersionsParameter([], { latest: '25.2.1', lts: '24.11.1' });
    await empty.addItem('current', plan(['current']));
    expect(empty.installs).toEqual(['24.11.1']);
  });

  it('installs the LTS (else latest) release for a range nothing fits', async () => {
    const p = new FakeVersionsParameter(['20.11.1'], { latest: '25.2.1', lts: '24.11.1' });
    await p.addItem('>=22.12', plan(['>=22.12']));
    expect(p.installs).toEqual(['24.11.1']);

    const onlyLatest = new FakeVersionsParameter(['20.11.1'], { latest: '25.2.1', lts: '24.11.1' });
    await onlyLatest.addItem('>=25', plan(['>=25']));
    expect(onlyLatest.installs).toEqual(['25.2.1']);

    const none = new FakeVersionsParameter(['20.11.1'], { latest: '25.2.1', lts: '24.11.1' });
    await expect(none.addItem('^21', plan(['^21']))).rejects.toThrow('Unable to find a release for "^21"');
  });

  it('removes the version a range or current matched', async () => {
    const p = new FakeVersionsParameter(['20.11.1', '22.12.0'], { latest: '25.2.1', lts: '24.11.1' });
    await p.removeItem('>=22', plan([], ['>=22']));
    expect(p.uninstalls).toEqual(['22.12.0']);
  });
});

describe('parseNodeReleaseList', () => {
  it('parses fnm list and list-remote output', () => {
    expect(parseNodeReleaseList('* v22.11.0 default, lts-latest\n* v25.2.1\n* system')).toEqual([
      { version: '22.11.0', annotations: 'default, lts-latest', isLts: false },
      { version: '25.2.1', annotations: '', isLts: false },
    ]);
    expect(parseNodeReleaseList('v22.11.0 (Jod)\nv23.0.0').map((l) => l.isLts)).toEqual([true, false]);
  });

  it('parses nvm ls-remote output', () => {
    const output = [
      '        v22.11.0   (LTS: Jod)',
      '->      v24.11.1   (Latest LTS: Krypton)',
      '        v26.13.1',
      '        v27.0.0-alpha.0.1.1',
    ].join('\n');

    const parsed = parseNodeReleaseList(output);
    expect(parsed.map((l) => l.version)).toEqual(['22.11.0', '24.11.1', '26.13.1']);
    expect(parsed.map((l) => l.isLts)).toEqual([true, true, false]);
  });

  it('skips prereleases', () => {
    expect(parseNodeReleaseList('v27.0.0-alpha.0.1.1\nv27.0.0-rc.1 (Foo)')).toEqual([]);
  });

  it('parses output with \\r\\n line endings', () => {
    const output = '        v24.11.1   (LTS: Krypton)\r\n        v26.15.0   (Latest LTS: Lithium)\r\nv27.0.0-alpha.0.3.0\r\n';
    const parsed = parseNodeReleaseList(output);
    expect(parsed.map((l) => l.version)).toEqual(['24.11.1', '26.15.0']);
    expect(parsed.map((l) => l.isLts)).toEqual([true, true]);
    expect(parsed[1].annotations).toBe('(Latest LTS: Lithium)');
  });
});

class FakeGlobalParameter extends GlobalVersionParameter<FakeConfig> {
  sets: string[] = [];

  constructor(versions: FakeVersionsParameter, public current: null | string) {
    super(versions);
  }

  protected async readGlobal() { return this.current; }
  protected async setGlobal(version: string) { this.sets.push(version); this.current = version; }
  override async remove() {}
}

describe('GlobalVersionParameter', () => {
  it('converges when the global is the version the keyword resolves to', async () => {
    const versions = new FakeVersionsParameter(['24.11.1'], { latest: '25.2.1', lts: '24.11.1' });
    expect(await new FakeGlobalParameter(versions, '24.11.1').refresh('lts', {})).toBe('lts');
    expect(await new FakeGlobalParameter(versions, '24.11.1').refresh('latest', {})).toBe('24.11.1');
  });

  it('sets the concrete version, never the keyword', async () => {
    const versions = new FakeVersionsParameter(['24.11.1', '25.2.1'], { latest: '25.2.1', lts: '24.11.1' });
    const global = new FakeGlobalParameter(versions, '24.11.1');
    await global.modify('latest', 'lts', { desiredConfig: {} } as unknown as Plan<FakeConfig>);
    await global.add('22', { desiredConfig: {} } as unknown as Plan<FakeConfig>);
    expect(global.sets).toEqual(['25.2.1', '22']);
  });

  it('current keeps the default unless a range of the versions list rules it out', async () => {
    const versions = new FakeVersionsParameter(['20.11.1', '24.11.1'], { latest: '25.2.1', lts: '24.11.1' });
    expect(await new FakeGlobalParameter(versions, '20.11.1').refresh('current', {})).toBe('current');
    expect(await new FakeGlobalParameter(versions, '20.11.1').refresh('current', { versions: ['>=22.12'] })).toBe('20.11.1');
    expect(await new FakeGlobalParameter(versions, '24.11.1').refresh('current', { versions: ['>=22.12'] })).toBe('current');

    const global = new FakeGlobalParameter(versions, '20.11.1');
    await global.modify('current', '20.11.1', { desiredConfig: { versions: ['>=22.12'] } } as unknown as Plan<FakeConfig>);
    expect(global.sets).toEqual(['24.11.1']);
  });

  it('current sets the newest installed version when there is no default', async () => {
    const versions = new FakeVersionsParameter(['20.11.1', '22.12.0'], { latest: '25.2.1', lts: '24.11.1' });
    const global = new FakeGlobalParameter(versions, null);
    await global.add('current', { desiredConfig: {} } as unknown as Plan<FakeConfig>);
    expect(global.sets).toEqual(['22.12.0']);
  });

  it('matches versions by segment and ranges by semver', async () => {
    const versions = new FakeVersionsParameter(['22.11.0'], { latest: '25.2.1', lts: '24.11.1' });
    expect(await new FakeGlobalParameter(versions, '22.11.0').refresh('22', {})).toBe('22');
    expect(await new FakeGlobalParameter(versions, '22.11.0').refresh('>=22', {})).toBe('>=22');
    expect(await new FakeGlobalParameter(versions, '22.11.0').refresh('>=24', {})).toBe('22.11.0');
  });

  it('matches a named default with the tool\'s own matching', async () => {
    const versions = new FakeVersionsParameter(['pypy3.10.7'], { latest: null, lts: null });
    expect(await new FakeGlobalParameter(versions, 'pypy3.10.7').refresh('pypy3.10', {})).toBe('pypy3.10');
    expect(await new FakeGlobalParameter(versions, 'pypy3.10.7').refresh('pypy3.9', {})).toBe('pypy3.10.7');
    expect(await new FakeGlobalParameter(versions, 'system').refresh('system', {})).toBe('system');
  });

  it('suggests the listed versions, then the installed ones, then the keywords', async () => {
    const versions = new FakeVersionsParameter(['20.11.1', '22.12.0'], { latest: null, lts: null });
    const { suggest } = new FakeGlobalParameter(versions, null).getSettings();
    expect(await suggest!('', { versions: ['20', '>=22.12'] })).toEqual(['20', '>=22.12', '22.12.0', '20.11.1', 'latest', 'lts', 'current']);
    expect(await suggest!('22', { versions: ['20'] })).toEqual(['22.12.0']);
  });
});
